import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { BookingService } from './booking.service';
import { AuthGuard } from 'src/auth/auth.guard';
import { CreateBookingDto } from './dto/create-booking.dto';

@Controller('booking')
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  // GET /booking — 인증된 사용자 ID로 내 예약 목록 조회
  @Get()
  @UseGuards(AuthGuard)
  myBooking(@Req() req) {
    return this.bookingService.myBooking(req.user.id);
  }

  // POST /booking — 로그인한 사용자의 예약 생성
  @Post()
  @UseGuards(AuthGuard)
  @UsePipes(new ValidationPipe({ whitelist: true }))
  Booking(@Req() req, @Body() body: CreateBookingDto) {
    return this.bookingService.Booking(req.user.id, body);
  }

  // POST /booking/:id/accept — 로그인한 가게 운영자의 예약 수락 요청을 받는다.
  @Post(':id/accept')
  @UseGuards(AuthGuard)
  acceptBooking(@Param('id') bookingId: string, @Req() req) {
    return this.bookingService.acceptBooking(bookingId, req.user.id);
  }

  // POST /booking/:id/reject — 로그인한 가게 운영자의 예약 거절 요청을 받는다.
  @Post(':id/reject')
  @UseGuards(AuthGuard)
  rejectBooking(@Param('id') bookingId: string, @Req() req) {
    return this.bookingService.rejectBooking(bookingId, req.user.id);
  }

  // POST /booking/:id/cancel — 로그인한 작가의 예약 취소 요청을 받는다.
  @Post(':id/cancel')
  @UseGuards(AuthGuard)
  cancelMyBooking(@Param('id') bookingId: string, @Req() req) {
    return this.bookingService.cancelMyBooking(bookingId, req.user.id);
  }
}
