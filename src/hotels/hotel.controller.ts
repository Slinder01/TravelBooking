import { Controller, Get, Post, Patch, Delete, Body, Param, Query, Put, UseGuards, UseInterceptors, UploadedFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiCookieAuth, ApiConsumes } from '@nestjs/swagger';
import { HotelService } from './hotel.service';
import { imageUploadOptions } from '../uploads/image-uploads.options';
import { CreateHotelDto } from './dto/create-hotel.dto';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { HotelPolicyDto } from './dto/hotel-policy.dto';
import { SearchHotelDto } from './dto/search-hotel.dto';
import { UpdateHotelDto } from './dto/update-hotel.dto';
import { CreateRoomAvailabilityDto } from './dto/create-room-availability.dto';
import { UpdateRoomAvailabilityDto } from './dto/update-room-availability.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/jwt-auth/optional-jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles/roles.guard';
import { Roles } from '../common/decorators/roles/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user/current-user.decorator';
import { UserRole } from '../users/users-role.enum';
import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface';

@ApiTags('Hotels & Rooms')
@Controller('hotels')
export class HotelController {
  constructor(private readonly hotelService: HotelService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Create a hotel profile (HTL-01)' })
  @ApiResponse({ status: 201, description: 'Hotel successfully created.' })
  async create(
    @Body() createHotelDto: CreateHotelDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotelService.create(createHotelDto, user.id);
  }

  @Get('search')
  @ApiOperation({ summary: 'Search and filter hotels by destination, rating, price, and guests (HTL-11, HTL-12)' })
  @ApiResponse({ status: 200, description: 'List of matching hotels.' })
  async searchHotels(@Query() searchDto: SearchHotelDto) {
    return this.hotelService.searchHotels(searchDto);
  }

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'List active hotels (Administrators also see inactive hotels)',
  })
  async findAll(
    @CurrentUser() currentUser?: AuthenticatedUser,
    @Query('includeInactive') includeInactive?: string,
  ) {
    const showInactive =
      currentUser?.role === UserRole.ADMINISTRATOR && includeInactive !== 'false';
    return this.hotelService.findAll(showInactive);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Get specific hotel details and its rooms (HTL-02)' })
  async findOne(
    @Param('id') id: string,
    @CurrentUser() currentUser?: AuthenticatedUser,
  ) {
    return this.hotelService.findOne(id, currentUser?.role === UserRole.ADMINISTRATOR);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Update hotel profile (HTL-01)' })
  async update(
    @Param('id') id: string,
    @Body() updateHotelDto: UpdateHotelDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotelService.update(id, updateHotelDto, user);
  }

  @Post(':id/photos')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a hotel photo (JPG/PNG, max 5 MB, up to 5 photos) (GEN-08)' })
  @UseInterceptors(FileInterceptor('file', imageUploadOptions('hotels')))
  async uploadPhoto(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotelService.uploadPhoto(id, file, user);
  }

  @Delete(':id/photos')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Remove a hotel photo (GEN-08)' })
  async removePhoto(
    @Param('id') id: string,
    @Body('url') url: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotelService.removePhoto(id, url, user);
  }

  @Post(':id/rooms')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Add a room to a hotel (HTL-03)' })
  async createRoom(
    @Param('id') hotelId: string,
    @Body() createRoomDto: CreateRoomDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotelService.createRoom(hotelId, createRoomDto, user);
  }

  @Patch(':id/rooms/:roomId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Update room details (HTL-05)' })
  async updateRoom(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @Body() updateRoomDto: UpdateRoomDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotelService.updateRoom(hotelId, roomId, updateRoomDto, user);
  }

  @Delete(':id/rooms/:roomId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Delete a room (HTL-06)' })
  async removeRoom(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotelService.removeRoom(hotelId, roomId, user);
  }

  @Get(':id/rooms/:roomId/availability')
  @ApiOperation({ summary: 'Get availability records for a specific room' })
  async getRoomAvailability(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
  ) {
    return this.hotelService.getRoomAvailability(hotelId, roomId);
  }

  @Put(':id/policies')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Set or update hotel cancellation and stay policies (HTL-09, HTL-10)' })
  async updatePolicies(
    @Param('id') hotelId: string,
    @Body() policyDto: HotelPolicyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotelService.updatePolicies(hotelId, policyDto, user);
  }

  @Post(':id/rooms/:roomId/availability')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Set availability and pricing for a room (HTL-04)' })
  async createRoomAvailability(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @Body() dto: CreateRoomAvailabilityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotelService.createRoomAvailability(hotelId, roomId, dto, user);
  }

  @Patch(':id/rooms/:roomId/availability/:availabilityId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Update availability and blocked dates for a room (HTL-05, HTL-06)' })
  async updateRoomAvailability(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @Param('availabilityId') availabilityId: string,
    @Body() dto: UpdateRoomAvailabilityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotelService.updateRoomAvailability(hotelId, roomId, availabilityId, dto, user);
  }

  @Get(':id/availability')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'Get overall hotel availability overview (HTL-08)' })
  async getHotelAvailability(
    @Param('id') hotelId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotelService.getHotelAvailability(hotelId, user);
  }

  @Get(':id/rooms/available')
  @ApiOperation({ summary: 'Check available rooms for specific dates (HTL-15)' })
  async getAvailableRooms(
    @Param('id') hotelId: string,
    @Query('checkIn') checkIn: string,
    @Query('checkOut') checkOut: string,
  ) {
    return this.hotelService.getAvailableRooms(hotelId, checkIn, checkOut);
  }

  @Get(':id/reservations')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.HOTEL_MODERATOR, UserRole.ADMINISTRATOR)
  @ApiCookieAuth('access_token')
  @ApiOperation({ summary: 'View reservations for the hotel moderator (HTL-22)' })
  async getHotelReservations(
    @Param('id') hotelId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotelService.getHotelReservations(hotelId, user);
  }
}
