import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { payDto } from './dto/pay.dto';
import axios from 'axios';
import { retryRequest } from 'src/common/utils/retry-request';
import { getPayment } from 'src/common/utils/get-payment';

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
    // 미결제 대기 예약을 승인 중으로 변경한 요청만 토스에 전달한다.
    const payStart = await this.prisma.db.orm.public.Reservations.where({
      id: booking.id,
      status: 'pending',
      paymentStatus: null,
    }).update({
      paymentStatus: 'confirming',
    });
    if (!payStart) {
      throw new ConflictException('이미 처리중이거나 결제된 예약입니다.');
    }

    // 응답이 없으면 같은 멱등키로 재시도하고, 실패하면 토스에서 결제 상태를 조회한다.
    const { data } = await axios
      .post(
        'https://api.tosspayments.com/v1/payments/confirm',
        {
          paymentKey: dto.paymentKey,
          orderId: dto.orderId,
          amount: dto.amount,
        },
        {
          auth: { username: secretKey, password: '' },
          headers: { 'Idempotency-Key': `confirm-${dto.paymentKey}` },
        },
      )
      .catch(retryRequest)
      .catch(() => getPayment(dto.paymentKey, secretKey));

    const isSamePayment =
      data.orderId === dto.orderId && data.paymentKey === dto.paymentKey;

    // 같은 결제의 승인 실패 또는 만료가 확인된 경우에만 다시 결제할 수 있게 한다.
    if (isSamePayment && ['ABORTED', 'EXPIRED'].includes(data.status)) {
      await this.prisma.db.orm.public.Reservations.where({
        id: booking.id,
        paymentStatus: 'confirming',
      }).update({ paymentStatus: null });
    }
    // 토스 승인 결과가 요청한 결제 건과 일치하는지 확인한다.
    if (
      !isSamePayment ||
      data.status !== 'DONE' ||
      data.totalAmount !== dto.amount
    ) {
      throw new BadGatewayException('토스 결제가 완료되지 않았습니다.');
    }

    // 이후 결제 취소에 사용할 결제 키와 결제 완료 상태를 기존 예약에 저장한다.
    const updateBooking = await this.prisma.db.orm.public.Reservations.where({
      id: booking.id,
      paymentStatus: 'confirming',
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
