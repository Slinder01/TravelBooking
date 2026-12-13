import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser } from '../common/decorators/current-user/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth/jwt-auth.guard';
import { AddFavouriteDto, ListFavouritesQueryDto } from './dtos/favourite.dto';
import { FavouritesService } from './favourites.service';

@ApiTags('Favourites')
@ApiCookieAuth('access_token')
@UseGuards(JwtAuthGuard)
@Controller('favourites')
export class FavouritesController {
  constructor(private readonly favouritesService: FavouritesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Save a hotel or public itinerary to favourites (BON-02)' })
  add(@CurrentUser() user: AuthUser, @Body() dto: AddFavouriteDto) {
    return this.favouritesService.add(user, dto);
  }

  @Get('ids')
  @ApiOperation({ summary: 'List saved hotel and itinerary IDs for the current user (BON-02)' })
  listIds(@CurrentUser() user: AuthUser) {
    return this.favouritesService.listIds(user);
  }

  @Get()
  @ApiOperation({ summary: 'List hydrated favourites with optional type filter and pagination (BON-02)' })
  list(@CurrentUser() user: AuthUser, @Query() query: ListFavouritesQueryDto) {
    return this.favouritesService.list(user, query);
  }

  @Delete(':itemType/:itemId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove a hotel or public itinerary from favourites (BON-02)' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('itemType') itemType: string,
    @Param('itemId') itemId: string,
  ) {
    return this.favouritesService.remove(user, itemType, itemId);
  }
}
