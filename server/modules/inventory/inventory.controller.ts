import { Body, Controller, Delete, Get, Inject, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard, RequirePermissions } from '../auth/auth.guard.ts';
import { CreateReturnDto, CreateStockInDto } from './inventory.dto.ts';
import { InventoryService } from './inventory.service.ts';

@ApiTags('Barang Masuk & Retur')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller()
export class InventoryController {
  constructor(@Inject(InventoryService) private readonly inventoryService: InventoryService) {}

  @Get('stock-ins')
  @RequirePermissions('stock_in', 'products')
  @ApiOperation({ summary: 'Riwayat barang masuk / restock' })
  findAllStockIns() {
    return this.inventoryService.findAllStockIns();
  }

  @Post('stock-ins')
  @RequirePermissions('stock_in', 'dashboard')
  @ApiOperation({ summary: 'Catat barang masuk (otomatis menambah stok & perbarui HPP)' })
  createStockIn(@Body() dto: CreateStockInDto) {
    return this.inventoryService.createStockIn(dto);
  }

  @Delete('stock-ins/:id')
  @RequirePermissions('stock_in', 'products')
  @ApiOperation({ summary: 'Hapus catatan barang masuk dan sesuaikan kembali stok produk' })
  removeStockIn(@Param('id', ParseIntPipe) id: number) {
    return this.inventoryService.removeStockIn(id);
  }

  @Get('returns')
  @RequirePermissions('returns')
  @ApiOperation({ summary: 'Riwayat retur barang (pelanggan & supplier)' })
  findAllReturns() {
    return this.inventoryService.findAllReturns();
  }

  @Post('returns')
  @RequirePermissions('returns')
  @ApiOperation({ summary: 'Catat retur barang dan sesuaikan stok' })
  createReturn(@Body() dto: CreateReturnDto) {
    return this.inventoryService.createReturn(dto);
  }

  @Delete('returns/:id')
  @RequirePermissions('returns')
  @ApiOperation({ summary: 'Hapus catatan retur barang dan kembalikan stok produk' })
  removeReturn(@Param('id', ParseIntPipe) id: number) {
    return this.inventoryService.removeReturn(id);
  }
}
