import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import express, { Express } from 'express';
import { AppModule } from './app.module.ts';

export interface NestExpressBundle {
  app: INestApplication;
  expressApp: Express;
}

export async function createNestExpressApp(
  existingExpressApp?: Express,
): Promise<NestExpressBundle> {
  const expressApp = existingExpressApp ?? express();

  // NestJS v11 ExpressAdapter reads `app.router` (Express 5); bridge it safely to Express 4's `_router`
  const expressAdapterApp = new Proxy(expressApp, {
    get(target, prop) {
      if (prop === 'router') {
        const internal = target as unknown as { _router?: unknown; lazyrouter?: () => void };
        if (!internal._router && typeof internal.lazyrouter === 'function') {
          internal.lazyrouter();
        }
        return internal._router;
      }
      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

  const app = await NestFactory.create(AppModule, new ExpressAdapter(expressAdapterApp), {
    logger: ['error', 'warn', 'log'],
  });

  app.enableCors({
    origin: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });
  app.setGlobalPrefix('api');

  const swaggerConfig = new DocumentBuilder()
    .setTitle('IR Beauty Store POS API')
    .setDescription(
      'Dokumentasi REST API Backend Nest.js untuk Aplikasi IR Beauty Store (POS, Scan Barcode, Import Excel, Autentikasi RBAC, Inventori, Barang Masuk, Retur, Pembukuan, Shift Kasir, Users & Roles).',
    )
    .setVersion('2.0.0')
    .addBearerAuth()
    .addTag('Autentikasi & Sesi', 'Login Email + PIN dan verifikasi hak akses Role (RBAC)')
    .addTag('Barang & Barcode', 'Manajemen katalog produk, kategori, import Excel massal, dan lookup barcode scanner')
    .addTag('Kasir & Penjualan', 'Shift buka/tutup kasir dan pemrosesan transaksi POS')
    .addTag('Barang Masuk & Retur', 'Pencatatan restock barang masuk dan retur barang')
    .addTag('Dashboard, Pengeluaran & Laporan', 'Overview finansial, analitik penjualan, pengeluaran, dan laporan laba rugi')
    .addTag('Sistem, Users, Roles & Settings', 'Manajemen pengguna, RBAC roles, pengaturan toko, dan skema PostgreSQL')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  const isVercel = Boolean(process.env.VERCEL);

  SwaggerModule.setup('api/docs', app, document, {
    customSiteTitle: 'IR Beauty Store — Swagger API Docs',
    ...(isVercel
      ? {
          customCssUrl: 'https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui.css',
          customJs: [
            'https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui-bundle.js',
            'https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui-standalone-preset.js',
          ],
        }
      : {}),
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: 'list',
      filter: true,
    },
  });

  await app.init();

  return { app, expressApp };
}
