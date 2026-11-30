import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { AuthGuard } from 'src/auth/auth.guard';
import { payDto } from './dto/pay.dto';

@Controller('payment')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  // POST /payment/pay — 로그인한 사용자의 예약 결제 승인 요청을 받는다.
  @Post('pay')
  @UseGuards(AuthGuard)
  Pay(@Req() req, @Body() body: payDto) {
    return this.paymentService.pay(req.user.id, body);
  }
}
