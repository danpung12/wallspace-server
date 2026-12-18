import axios from 'axios';

// 요청을 직접 취소한 경우를 제외하고, 응답을 받지 못하면 기존 설정으로 한 번 재시도한다.
export const retryRequest = (error: unknown) => {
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
};
