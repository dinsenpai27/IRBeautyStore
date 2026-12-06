import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin@kasirku.id', description: 'Email user terdaftar' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '123456', description: 'PIN / Password login kasir' })
  @IsString()
  @IsNotEmpty()
  pin!: string;

  @ApiPropertyOptional({ example: false, description: 'Perpanjang sesi hingga 7 hari' })
  @IsBoolean()
  @IsOptional()
  rememberMe?: boolean;
}

export class RegisterDto {
  @ApiProperty({ example: 'Andi Pratama', description: 'Nama lengkap operator / kasir' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 'andi.kasir@kasirku.id', description: 'Email login unik' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '654321', description: 'PIN login minimal 4 karakter' })
  @IsString()
  @MinLength(4)
  pin!: string;
}

export class ChangePinDto {
  @ApiProperty({ example: '123456', description: 'PIN saat ini' })
  @IsString()
  @IsNotEmpty()
  currentPin!: string;

  @ApiProperty({ example: '789012', description: 'PIN baru (minimal 4 karakter)' })
  @IsString()
  @MinLength(4)
  newPin!: string;
}
