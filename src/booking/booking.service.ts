import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotAcceptableException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import dayjs from 'dayjs';
import isBetween from 'dayjs/plugin/isBetween';
import { randomUUID } from 'crypto';
import axios from 'axios';

dayjs.extend(isBetween);

@Injectable()
export class BookingService {
  constructor(private readonly prisma: PrismaService) {}

  // 전달받은 작가 ID와 일치하는 예약 목록 조회
  async myBooking(artistId: string) {
    const bookings = await this.prisma.db.orm.public.Reservations.where({
      artistId,
    }).all();
    return bookings;
  }

  // 본인 작품과 날짜별 공간 정원을 확인하고 대기 상태의 예약을 생성한다.
  // 1. 공간의 존재 여부, 가게 일치 여부와 요금 설정을 확인한다.
  // 2. 예약할 작품이 로그인한 사용자의 작품인지 확인한다.
  // 3. 날짜 순서를 확인하고 이용 일수와 수수료를 반영해 총액을 계산한다.
  // 4. 취소되지 않은 기존 예약을 조회해 신청 기간의 날짜별 정원을 확인한다.
  // 5. 검증을 통과하면 인증된 사용자의 예약을 pending 상태로 저장한다.
  async Booking(artistId: string, dto: CreateBookingDto) {
    return this.prisma.db.transaction(async (tx) => {
      // 같은 공간의 다음 예약은 현재 예약 저장이 끝난 뒤 정원을 확인하도록 공간 행을 잠근다.
      const space = await tx.orm.public.Spaces.where({
        id: dto.spaceId,
      })
        .forUpdate()
        .first();

      if (!space) {
        throw new NotFoundException('공간을 찾을 수 없습니다');
      }

      if (space.locationId !== dto.locationId) {
        throw new ConflictException('공간이 일치하지 않습니다');
      }

      if (space.price === null) {
        throw new NotAcceptableException('요금이 Null 입니다');
      }

      const artist = await tx.orm.public.Artworks.where({
        id: dto.artworkId,
      })
        .select('artistId')
        .first();

      // 작품이 없거나 다른 사람 소유인 경우 모두 예약을 막는다.
      if (artistId !== artist?.artistId) {
        throw new NotFoundException('해당 예약의 작가가 아닙니다.');
      }

      const dayCost = Number(space.price);

      const totalday = dayjs(dto.endDate).diff(dto.startDate, 'day');

      if (totalday < 0) {
        throw new BadRequestException('날짜가 잘못되었습니다.');
      }

      // 시작일과 종료일을 모두 포함하고, 수수료 10%를 더한 총액을 원 단위로 반올림한다.
      const totalPrice = Math.round(dayCost * (totalday + 1) * 1.1);

      // 같은 공간에서 신청 기간과 하루라도 겹치는 예약을 가져오고, 취소된 예약은 제외한다.
      const booking = await tx.orm.public.Reservations.where({
        spaceId: dto.spaceId,
      })
        .where((b) => b.startDate.lte(dto.endDate))
        .where((b) => b.endDate.gte(dto.startDate))
        .where((b) => b.status.neq('cancelled'))
        .all();

      // 예약마다 겹치는 날짜가 다르므로, 전체 예약 수가 아닌 하루별 예약 수를 확인한다.
      for (let i = 0; i <= totalday; i++) {
        const date = dayjs(dto.startDate).add(i, 'day');

        // 예약 1건은 작품 1개이며, 시작일과 종료일도 자리를 차지하므로 '[]'로 포함한다.
        const count = booking.filter((b) =>
          date.isBetween(b.startDate, b.endDate, 'day', '[]'),
        ).length;

        if (count >= space.maxArtworks) {
          throw new ConflictException('예약 가능한 자리가 없습니다.');
        }
      }

      // 검증을 통과한 예약을 결제용 주문번호와 함께 대기 상태로 저장한다.
      const bookings = await tx.orm.public.Reservations.create({
        ...dto,
        artistId,
        status: 'pending',
        totalPrice,
        orderId: randomUUID(),
      });

      return bookings;
    });
  }

  // 가게 운영자가 결제된 예약을 수락하면 예약을 확정한다.
  async acceptBooking(bookingId: string, userId: string) {
    // 예약을 조회해 수락 권한을 확인할 가게를 찾는다.
    const booking = await this.prisma.db.orm.public.Reservations.where({
      id: bookingId,
    }).first();

    if (!booking) {
      throw new NotFoundException('예약을 찾을 수 없습니다.');
    }

    // 가게에 등록된 운영자와 로그인한 사용자 ID를 대조한다.
    const location = await this.prisma.db.orm.public.Locations.where({
      id: booking?.locationId,
    })
      .select('managerId')
      .first();

    if (location?.managerId !== userId) {
      throw new ForbiddenException('이 예약을 수락할 권한이 없습니다.');
    }
    // 결제가 완료된 대기 예약만 확정한다.
    const updatedBooking = await this.prisma.db.orm.public.Reservations.where({
      id: bookingId,
      status: 'pending',
      paymentStatus: 'paid',
    }).update({ status: 'confirmed' });

    if (!updatedBooking) {
      throw new ConflictException('현재 상태에서는 예약을 수락할 수 없습니다.');
    }
  }

  // 거절과 취소에 필요한 예약을 조회하고, 없으면 처리를 중단한다.
  async searchBooking(bookingId: string) {
    const booking = await this.prisma.db.orm.public.Reservations.where({
      id: bookingId,
    }).first();

    if (!booking) {
      throw new NotFoundException('예약을 찾을 수 없습니다.');
    }

    return booking;
  }

  // 가게 운영 권한을 확인한 뒤 공통 환불 처리를 요청한다.
  async rejectBooking(bookingId: string, userId: string) {
    const booking = await this.searchBooking(bookingId);

    // 가게에 등록된 운영자와 로그인한 사용자 ID를 대조한다.
    const location = await this.prisma.db.orm.public.Locations.where({
      id: booking.locationId,
    })
      .select('managerId')
      .first();

    if (location?.managerId !== userId) {
      throw new ForbiddenException('이 예약을 거절할 권한이 없습니다.');
    }

    await this.cancelBooking(booking);
  }

  // 예약을 신청한 작가만 본인 예약을 취소할 수 있다.
  async cancelMyBooking(bookingId: string, userId: string) {
    const booking = await this.searchBooking(bookingId);

    if (booking.artistId !== userId) {
      throw new ForbiddenException('이 예약을 취소할 권한이 없습니다.');
    }

    await this.cancelBooking(booking);
  }

  // 운영자와 작가의 요청에 따라 결제된 대기 또는 확정 예약을 전액 환불한다.
  async cancelBooking(booking) {
    // 예약 상태와 결제 완료 여부, 환불에 필요한 결제 키를 확인한다.
    if (
      (booking.status !== 'pending' && booking.status !== 'confirmed') ||
      booking.paymentStatus !== 'paid' ||
      !booking.paymentKey
    ) {
      throw new ConflictException('현재 상태에서는 예약을 거절할 수 없습니다.');
    }

    const secretKey = process.env.TOSS_SECRET_KEY;

    if (!secretKey) {
      throw new InternalServerErrorException(
        '토스 시크릿키가 설정되지 않았습니다.',
      );
    }

    // 결제 상태를 먼저 변경해 동시에 들어온 요청 중 한 건만 취소를 진행한다.
    const cancelStart = await this.prisma.db.orm.public.Reservations.where({
      id: booking.id,
      status: booking.status,
      paymentStatus: 'paid',
    }).update({ paymentStatus: 'cancelling' });

    if (!cancelStart) {
      throw new ConflictException('예약 상태가 변경되었습니다.');
    }

    // 취소 금액을 생략해 승인된 결제의 전액을 취소한다.
    try {
      const { data } = await axios
        .post(
          `https://api.tosspayments.com/v1/payments/${booking.paymentKey}/cancel`,
          { cancelReason: '가게 운영자가 예약을 거절했습니다.' },
          {
            auth: { username: secretKey, password: '' },
            headers: {
              'Idempotency-Key': `cancel-${booking.id}`,
            },
          },
        )
        .catch((error) => {
          // 응답을 받지 못한 경우에만 같은 멱등키로 한 번 더 요청한다.
          if (
            axios.isAxiosError(error) &&
            error.config &&
            error.request &&
            !error.response &&
            error.code !== 'ERR_CANCELED'
          ) {
            return axios.request(error.config);
          }

          throw error;
        });

      // 요청한 결제 건의 전액 취소가 확인된 뒤에만 예약을 갱신한다.
      if (
        data.status !== 'CANCELED' ||
        data.paymentKey !== booking.paymentKey
      ) {
        throw new BadGatewayException('토스 결제 취소가 완료되지 않았습니다.');
      }

      // 취소 처리 중인 예약에 전액 환불 결과를 저장한다.
      const cancelComplete = await this.prisma.db.orm.public.Reservations.where(
        {
          id: booking.id,
          status: booking.status,
          paymentStatus: 'cancelling',
        },
      ).update({ status: 'cancelled', paymentStatus: 'cancelled' });

      if (!cancelComplete) {
        throw new ConflictException('예약 거절 상태를 저장할 수 없습니다.');
      }
    } catch (error) {
      // 취소 응답을 확인하거나 저장하지 못한 경우 토스에서 결제 상태를 다시 조회한다.
      const { data } = await axios.get(
        `https://api.tosspayments.com/v1/payments/${booking.paymentKey}`,
        { auth: { username: secretKey, password: '' } },
      );

      // 환불 거절 사유가 확인되고 결제가 유지된 경우에만 결제 완료 상태로 되돌린다.
      const errorCode = axios.isAxiosError(error)
        ? error.response?.data?.code
        : undefined;
      if (
        data.status === 'DONE' &&
        (errorCode === 'REFUND_REJECTED' ||
          errorCode === 'INVALID_REFUND_ACCOUNT_INFO' ||
          errorCode === 'INVALID_REFUND_ACCOUNT_NUMBER' ||
          errorCode === 'FORBIDDEN_BANK_REFUND_REQUEST' ||
          errorCode === 'FAILED_CLOSED_ACCOUNT_REFUND')
      ) {
        await this.prisma.db.orm.public.Reservations.where({
          id: booking.id,
          status: booking.status,
          paymentStatus: 'cancelling',
        }).update({ paymentStatus: 'paid' });
      }

      // 재조회로 전액 환불을 확인한 경우에도 예약과 결제 상태를 함께 변경한다.
      if (data.status === 'CANCELED') {
        const cancelComplete =
          await this.prisma.db.orm.public.Reservations.where({
            id: booking.id,
            status: booking.status,
            paymentStatus: 'cancelling',
          }).update({ status: 'cancelled', paymentStatus: 'cancelled' });

        if (!cancelComplete) {
          throw new ConflictException('예약 거절 상태를 저장할 수 없습니다.');
        }
      } else {
        throw new BadGatewayException('결제 취소가 완료되지 않았습니다');
      }
    }
  }
}
