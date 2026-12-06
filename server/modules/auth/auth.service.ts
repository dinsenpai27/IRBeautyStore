import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'node:crypto';
import { DatabaseService } from '../../database/database.service.ts';
import { ChangePinDto, LoginDto, RegisterDto } from './auth.dto.ts';
import { hashPin, isHashedPin, verifyPin } from './password.util.ts';

export interface AuthenticatedUser {
  id: number;
  name: string;
  email: string;
  roleId: number;
  roleName: string;
  permissions: string[];
  isActive: boolean;
}

interface TokenPayload {
  jti: string;
  userId: number;
  email: string;
  pinSig: string;
  exp: number;
}

interface FailedAttemptTracker {
  count: number;
  lockedUntil: number;
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 60 * 1000;

@Injectable()
export class AuthService {
  private readonly secret = process.env.JWT_SECRET || 'kasirku-pos-local-secret-2026';
  private readonly revokedJtis = new Map<string, number>();
  private readonly failedAttempts = new Map<string, FailedAttemptTracker>();

  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  private pinSignature(storedPin: string): string {
    return crypto.createHmac('sha256', this.secret).update(storedPin).digest('base64url').slice(0, 12);
  }

  private signToken(payload: TokenPayload): string {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto.createHmac('sha256', this.secret).update(body).digest('base64url');
    return `${body}.${sig}`;
  }

  private cleanupRevoked() {
    const now = Date.now();
    for (const [jti, exp] of this.revokedJtis.entries()) {
      if (exp < now) this.revokedJtis.delete(jti);
    }
  }

  private decodeToken(token: string): TokenPayload {
    const parts = token.split('.');
    if (parts.length !== 2) {
      throw new UnauthorizedException('Format token tidak valid.');
    }
    const [body, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', this.secret).update(body).digest('base64url');
    if (sig !== expectedSig) {
      throw new UnauthorizedException('Signature token tidak valid.');
    }
    let parsed: TokenPayload;
    try {
      parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as TokenPayload;
    } catch {
      throw new UnauthorizedException('Payload token rusak.');
    }
    if (!parsed.exp || Date.now() > parsed.exp) {
      throw new UnauthorizedException('Sesi login telah berakhir. Silakan login kembali.');
    }
    if (parsed.jti && this.revokedJtis.has(parsed.jti)) {
      throw new UnauthorizedException('Sesi telah logout. Silakan login kembali.');
    }
    return parsed;
  }

  private issueAuthResponse(userId: number, rememberMe = false) {
    const user = this.db.data.users.find((u) => u.id === userId)!;
    const authUser = this.buildAuthUser(userId);
    const ttlMs = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const expiresAt = Date.now() + ttlMs;

    const accessToken = this.signToken({
      jti: crypto.randomUUID(),
      userId: user.id,
      email: user.email,
      pinSig: this.pinSignature(user.pin),
      exp: expiresAt,
    });

    return {
      accessToken,
      expiresAt: new Date(expiresAt).toISOString(),
      user: authUser,
    };
  }

  buildAuthUser(userId: number): AuthenticatedUser {
    const user = this.db.data.users.find((u) => u.id === userId);
    if (!user) {
      throw new UnauthorizedException('Akun pengguna tidak ditemukan.');
    }
    if (!user.isActive) {
      throw new UnauthorizedException('Akun Anda sedang dinonaktifkan oleh Administrator.');
    }
    const role = this.db.data.roles.find((r) => r.id === user.roleId);
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      roleId: user.roleId,
      roleName: role?.name || 'User',
      permissions: role?.permissions || [],
      isActive: user.isActive,
    };
  }

  async login(dto: LoginDto) {
    const email = (dto.email || '').trim().toLowerCase();
    const pin = (dto.pin || '').trim();

    if (!email || !pin) {
      throw new BadRequestException('Email dan PIN wajib diisi.');
    }

    const tracker = this.failedAttempts.get(email);
    if (tracker && tracker.lockedUntil > Date.now()) {
      const waitSec = Math.ceil((tracker.lockedUntil - Date.now()) / 1000);
      throw new HttpException(
        `Terlalu banyak percobaan login gagal. Coba lagi dalam ${waitSec} detik.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    let user = this.db.data.users.find((u) => u.email.toLowerCase() === email);
    if ((!user || !verifyPin(pin, user.pin)) && this.db.isPostgresEnabled) {
      await this.db.refreshFromPostgres();
      user = this.db.data.users.find((u) => u.email.toLowerCase() === email);
    }

    if (!user || !verifyPin(pin, user.pin)) {
      const nextCount = (tracker?.count || 0) + 1;
      if (nextCount >= MAX_FAILED_ATTEMPTS) {
        this.failedAttempts.set(email, { count: 0, lockedUntil: Date.now() + LOCK_DURATION_MS });
      } else {
        this.failedAttempts.set(email, { count: nextCount, lockedUntil: 0 });
      }
      throw new UnauthorizedException('Email atau PIN salah.');
    }

    this.failedAttempts.delete(email);

    if (!user.isActive) {
      throw new UnauthorizedException('Akun Anda dinonaktifkan. Hubungi Administrator.');
    }

    // Transparently upgrade legacy plaintext PIN to salted scrypt hash
    if (!isHashedPin(user.pin)) {
      user.pin = hashPin(pin);
      await this.db.commit();
    }

    return this.issueAuthResponse(user.id, Boolean(dto.rememberMe));
  }

  async register(dto: RegisterDto) {
    const name = (dto.name || '').trim();
    const email = (dto.email || '').trim().toLowerCase();
    const pin = (dto.pin || '').trim();

    if (!name) {
      throw new BadRequestException('Nama lengkap wajib diisi.');
    }
    if (!email || !email.includes('@')) {
      throw new BadRequestException('Format email tidak valid.');
    }
    if (pin.length < 4) {
      throw new BadRequestException('PIN minimal 4 karakter.');
    }
    if (this.db.isPostgresEnabled) {
      await this.db.refreshFromPostgres();
    }
    if (this.db.data.users.some((u) => u.email.toLowerCase() === email)) {
      throw new BadRequestException(`Email "${email}" sudah terdaftar. Silakan login.`);
    }

    // Assign default Kasir role (never self-elevate to Administrator)
    const defaultRole =
      this.db.data.roles.find((r) => r.name.toLowerCase() === 'kasir') ||
      this.db.data.roles.find((r) => r.id !== 1) ||
      this.db.data.roles[0];

    if (!defaultRole) {
      throw new BadRequestException('Role default belum tersedia di sistem.');
    }

    const user = {
      id: this.db.nextId('users'),
      name,
      email,
      pin: hashPin(pin),
      roleId: defaultRole.id,
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    this.db.data.users.push(user);
    await this.db.commit();

    return this.issueAuthResponse(user.id, false);
  }

  async changePin(userId: number, dto: ChangePinDto) {
    const user = this.db.data.users.find((u) => u.id === userId);
    if (!user) {
      throw new UnauthorizedException('Pengguna tidak ditemukan.');
    }

    const currentPin = (dto.currentPin || '').trim();
    const newPin = (dto.newPin || '').trim();

    if (!verifyPin(currentPin, user.pin)) {
      throw new BadRequestException('PIN lama tidak sesuai.');
    }
    if (newPin.length < 4) {
      throw new BadRequestException('PIN baru minimal 4 karakter.');
    }

    user.pin = hashPin(newPin);
    await this.db.commit();

    return {
      success: true,
      ...this.issueAuthResponse(user.id, false),
    };
  }

  logout(token?: string) {
    this.cleanupRevoked();
    if (token) {
      try {
        const payload = this.decodeToken(token);
        if (payload.jti) {
          this.revokedJtis.set(payload.jti, payload.exp);
        }
      } catch {
        // Ignore already expired/invalid token on logout
      }
    }
    return { success: true };
  }

  async verifyBearerToken(token: string): Promise<AuthenticatedUser> {
    const payload = this.decodeToken(token);
    let user = this.db.data.users.find((u) => u.id === payload.userId);
    if ((!user || (payload.pinSig && payload.pinSig !== this.pinSignature(user.pin))) && this.db.isPostgresEnabled) {
      await this.db.refreshFromPostgres();
      user = this.db.data.users.find((u) => u.id === payload.userId);
    }
    if (!user) {
      throw new UnauthorizedException('Akun pengguna tidak ditemukan.');
    }
    if (payload.pinSig && payload.pinSig !== this.pinSignature(user.pin)) {
      throw new UnauthorizedException('PIN akun telah diubah. Silakan login kembali.');
    }
    return this.buildAuthUser(payload.userId);
  }
}
