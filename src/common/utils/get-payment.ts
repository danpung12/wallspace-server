import axios from 'axios';

// 결제 키로 토스에 기록된 결제 상태와 주문 정보를 조회한다.
export const getPayment = (paymentKey: string, secretKey: string) =>
  axios.get(`https://api.tosspayments.com/v1/payments/${paymentKey}`, {
    auth: { username: secretKey, password: '' },
  });
