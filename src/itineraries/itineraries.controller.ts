import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ItinerariesService } from './itineraries.service';
import { ItineraryTravelSearchService } from './itinerary-travel-search.service';
import { FxService } from './fx.service';
import * as D from './dto/itinerary.dto';
import { LinkBookingDto } from './dto/link-booking.dto';
import { CurrentUser } from '../common/decorators/current-user/current-user.decorator';
import type { AuthUser } from '../common/auth-user';
import { JwtAuthGuard } from '../common/guards/jwt-auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/jwt-auth/optional-jwt-auth.guard';

@ApiTags('Itineraries')
@Controller('itineraries')
export class ItinerariesController {
  constructor(
    private svc: ItinerariesService,
    private travel: ItineraryTravelSearchService,
    private fx: FxService,
  ) {}

  // ---- PUBLIC (no guard) -- declared first ----
  @Get('currencies')
  @ApiOperation({ summary: 'Currency codes accepted for budgets and the budget summary (ITN-14, ITN-18)' })
  currencies() { return this.fx.listSupported(); }

  @Get('public/search') publicSearch(@Query() q: D.PublicSearchItinerariesDto) { return this.svc.publicSearch(q); }
  @Get('public/:id') getPublic(@Param('id') id: string) { return this.svc.getPublic(id); }

  // ---- PRIVATE ----
  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Post() create(@Body() d: D.CreateItineraryDto, @CurrentUser() u: AuthUser) { return this.svc.create(d, u); }
  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Get() list(@Query() q: D.ListItinerariesQueryDto, @CurrentUser() u: AuthUser) { return this.svc.listMine(u, q.page ?? 1, q.limit ?? 10); }
  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Get(':id') get(@Param('id') id: string, @CurrentUser() u: AuthUser) { return this.svc.getOne(id, u); }
  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Patch(':id') update(@Param('id') id: string, @Body() d: D.UpdateItineraryDto, @CurrentUser() u: AuthUser) { return this.svc.update(id, d, u); }
  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Delete(':id') remove(@Param('id') id: string, @CurrentUser() u: AuthUser) { return this.svc.remove(id, u); }

  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Post(':id/days') addDay(@Param('id') id: string, @Body() d: D.CreateDayDto, @CurrentUser() u: AuthUser) { return this.svc.addDay(id, d, u); }
  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Patch(':id/days/reorder') reorder(@Param('id') id: string, @Body() d: D.ReorderDaysDto, @CurrentUser() u: AuthUser) { return this.svc.reorderDays(id, d, u); }
  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Patch(':id/days/:dayId') updateDay(@Param('id') id: string, @Param('dayId') dayId: string, @Body() d: D.UpdateDayDto, @CurrentUser() u: AuthUser) { return this.svc.updateDay(id, dayId, d, u); }
  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Delete(':id/days/:dayId') removeDay(@Param('id') id: string, @Param('dayId') dayId: string, @CurrentUser() u: AuthUser) { return this.svc.removeDay(id, dayId, u); }

  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Post(':id/days/:dayId/activities') addActivity(@Param('id') id: string, @Param('dayId') dayId: string, @Body() d: D.ActivityDto, @CurrentUser() u: AuthUser) { return this.svc.addActivity(id, dayId, d, u); }
  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Post(':id/days/:dayId/budgets') addBudget(@Param('id') id: string, @Param('dayId') dayId: string, @Body() d: D.BudgetDto, @CurrentUser() u: AuthUser) { return this.svc.addBudget(id, dayId, d, u); }

  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Post(':id/transport-costs') addTransport(@Param('id') id: string, @Body() d: D.TransportCostDto, @CurrentUser() u: AuthUser) { return this.svc.addTransport(id, d, u); }
  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Get(':id/budget-summary')
  summary(
    @Param('id') id: string,
    @Query('currency') c: string | string[] | undefined,
    @CurrentUser() u: AuthUser,
  ) {
    if (Array.isArray(c)) {
      throw new BadRequestException('currency must be a single currency code');
    }
    return this.svc.budgetSummary(id, c || 'USD', u);
  }
  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Post(':id/clone') clone(@Param('id') id: string, @CurrentUser() u: AuthUser) { return this.svc.clone(id, u); }

  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Get(':id/hotels')
  @ApiOperation({ summary: 'Search hotels for each city stay of the itinerary (ITN-25)' })
  hotels(@Param('id') id: string, @Query() q: D.ItineraryHotelSearchDto, @CurrentUser() u: AuthUser) { return this.travel.searchHotels(id, q, u); }

  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Get(':id/flights')
  @ApiOperation({ summary: 'Search flights between consecutive itinerary cities (ITN-26)' })
  flights(@Param('id') id: string, @Query() q: D.ItineraryFlightSearchDto, @CurrentUser() u: AuthUser) { return this.travel.searchFlights(id, q, u); }

  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Post(':id/bookings')
  @ApiOperation({ summary: 'Link a confirmed flight or hotel booking to an itinerary day (ITN-27)' })
  linkBooking(@Param('id') id: string, @Body() d: LinkBookingDto, @CurrentUser() u: AuthUser) {
    return this.svc.linkBooking(id, d, u);
  }

  @ApiCookieAuth('access_token') @UseGuards(JwtAuthGuard) @Delete(':id/bookings/:linkId')
  @ApiOperation({ summary: 'Unlink a booking from an itinerary (ITN-27)' })
  unlinkBooking(@Param('id') id: string, @Param('linkId') linkId: string, @CurrentUser() u: AuthUser) {
    return this.svc.unlinkBooking(id, linkId, u);
  }

  @Get(':id/pdf')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Export an itinerary as a downloadable PDF (ITN-28)' })
  @ApiQuery({ name: 'currency', required: false, example: 'EGP' })
  async exportPdf(
    @Param('id') id: string,
    @Query('currency') currency: string | string[] | undefined,
    @CurrentUser() user: AuthUser | null | undefined,
    @Res() res: Response,
  ) {
    if (Array.isArray(currency)) {
      throw new BadRequestException('currency must be a single currency code');
    }
    const { buffer, filename } = await this.svc.exportPdf(id, currency || 'EGP', user ?? undefined);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  }
}
