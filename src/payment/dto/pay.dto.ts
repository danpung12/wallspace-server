/**
 * 예약 결제 승인 요청
 *
 * - paymentKey: 결제 인증 후 토스가 발급한 결제 키
 * - orderId: 예약 생성 시 발급한 결제 주문번호
 * - amount: 요청에 담긴 결제 금액(원)
 */
export class payDto {
  paymentKey!: string;
  orderId!: string;
  amount!: number;
}
