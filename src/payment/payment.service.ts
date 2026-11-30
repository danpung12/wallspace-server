import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { payDto } from './dto/pay.dto';
import axios from 'axios';

@Injectable()
export class PaymentService {
  constructor(private readonly prisma: PrismaService) {}

  // 결제할 주문번호와 작가 ID가 일치하는 예약 한 건을 조회한다.
  async findMyBooking(artistId: string, orderId: string) {
    const booking = await this.prisma.db.orm.public.Reservations.where({
      artistId,
      orderId,
    }).first();

    if (!booking) {
      throw new NotFoundException('예약이 없습니다.');
    }

    return booking;
  }

  // 토스에서 예약 결제를 승인하고 기존 예약에 결제 결과를 기록한다.
  // 1. 로그인한 사용자의 예약을 조회하고 저장된 금액과 비교한다.
  // 2. 서버 시크릿 키로 토스에 승인을 요청하고 응답을 확인한다.
  // 3. 승인된 결제 정보와 완료 상태를 기존 예약에 저장한다.
  async pay(artistId: string, dto: payDto) {
    const booking = await this.findMyBooking(artistId, dto.orderId);
    if (dto.amount !== booking.totalPrice) {
      throw new BadRequestException('금액이 일치하지 않습니다.');
    }

    const secretKey = process.env.TOSS_SECRET_KEY;

    if (!secretKey) {
      throw new InternalServerErrorException(
        '토스 시크릿키가 설정되지 않았습니다.',
      );
    }
    // 토스 승인 API에 주문번호, 결제 키, 검증한 금액을 전달한다.
    const { data } = await axios
      .post(
        'https://api.tosspayments.com/v1/payments/confirm',
        {
          paymentKey: dto.paymentKey,
          orderId: dto.orderId,
          amount: dto.amount,
        },
        { auth: { username: secretKey, password: '' } },
      )
      .catch(() => {
        throw new BadGatewayException('토스 결제 승인에 실패했습니다.');
      });

    // 토스 승인 결과가 요청한 결제 건과 일치하는지 확인한다.
    if (
      data.status !== 'DONE' ||
      data.orderId !== dto.orderId ||
      data.paymentKey !== dto.paymentKey ||
      data.totalAmount !== dto.amount
    ) {
      throw new BadGatewayException('토스 결제가 완료되지 않았습니다.');
    }

    // 이후 결제 취소에 사용할 결제 키와 결제 완료 상태를 기존 예약에 저장한다.
    const updateBooking = await this.prisma.db.orm.public.Reservations.where({
      id: booking.id,
    }).update({
      paymentKey: data.paymentKey,
      paidAmount: data.totalAmount,
      paymentStatus: 'paid',
    });

    // 갱신된 예약이 없으면 결제 정보 저장 실패로 처리한다.
    if (!updateBooking) {
      throw new BadGatewayException('예약 업데이트가 완료되지 않았습니다.');
    }
  }
}
