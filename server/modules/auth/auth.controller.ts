import { Body, Controller, Get, Headers, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ChangePinDto, LoginDto, RegisterDto } from './auth.dto.ts';
import { AuthGuard, type AuthenticatedRequest } from './auth.guard.ts';
import { AuthService } from './auth.service.ts';

@ApiTags('Autentikasi & Sesi')
@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Post('login')
  @ApiOperation({ summary: 'Login user berdasarkan Email & PIN untuk mendapatkan token RBAC' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('register')
  @ApiOperation({ summary: 'Registrasi akun kasir / operator baru (default role: Kasir)' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Ambil profil user aktif beserta hak akses role terbaru' })
  me(@Req() req: AuthenticatedRequest) {
    return req.user;
  }

  @Post('change-pin')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Ubah PIN login milik akun yang sedang aktif' })
  changePin(@Req() req: AuthenticatedRequest, @Body() dto: ChangePinDto) {
    return this.authService.changePin(req.user!.id, dto);
  }

  @Post('logout')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout dan cabut (revoke) token sesi aktif' })
  logout(@Headers('authorization') authHeader?: string) {
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : undefined;
    return this.authService.logout(token);
  }
}
