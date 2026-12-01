<p align="center">
  <img src="./docs/assets/withart-logo.png" width="88" height="88" alt="WithArt 위드아트 로고" />
</p>

<h1 align="center">WithArt · 위드아트</h1>

<p align="center">
  <strong>작가와 공간 운영자를 연결하는,<br />유휴 벽면 전시 공간 예약 서비스.</strong>
</p>

<p align="center">
  <a href="https://withart.vercel.app">🌐 웹 서비스</a> ·
  <a href="https://play.google.com/store/apps/details?id=com.withart.service&hl=ko">📱 Google Play</a>
</p>

## 1. 프로젝트 소개 📝

위드아트는 전시할 곳을 찾는 작가와 활용 가능한 벽면 공간을 가진 운영자를 연결하는 서비스입니다.
작가는 지도에서 공간을 찾고 작품과 전시 기간을 선택해 예약하며, 공간 운영자는 공간을 등록하고 예약을 관리합니다.

유휴 벽면을 전시 공간으로 연결하는 비즈니스 모델을 기획하고 특허를 출원했습니다.
서비스 기획과 기능·이용 흐름 설계부터 통신판매업 신고, 토스 결제 서비스 신청, 웹 배포와 앱 심사까지 직접 진행해 **웹과 Google Play 앱을 출시했습니다.**

초기 웹·앱과 기존 서비스 코드는 **AI를 활용해 제작했습니다.**
이 저장소에서는 기존 Next.js·Supabase 서비스의 **예약·결제 로직을 NestJS로 직접 개발**하고 있습니다. 작가가 작품을 예약하고 결제한 뒤, 가게 운영자가 전시를 수락하거나 거절하면 전액 환불하는 흐름입니다.

예약 생성과 토스 결제 승인까지 `main`에 반영했습니다. 운영자 수락·거절과 전액 환불은 [PR #9](https://github.com/danpung12/wallspace-server/pull/9)에 구현했고, 출시한 웹·앱의 API 전환은 후속 작업입니다.

### 개발 기간 📅

| 구분 | 기간 |
| --- | --- |
| 🎨 전체 프로젝트 | 2025.09 ~ 진행 중 |
| ⚙️ NestJS 백엔드 구축 | 2026.10 ~ 진행 중 |

### 담당 범위 🧑‍💻

| 구분 | 내용 |
| --- | --- |
| 💡 기획·설계 | 비즈니스 모델 기획, 작가·공간 운영자의 기능과 이용 흐름 설계 |
| 📄 특허 | 유휴 벽면 전시 매칭·임대 중개 모델에 대한 특허 출원 |
| 📋 출시 준비 | 통신판매업 신고, 토스 결제 서비스 신청, 앱 심사 진행 |
| 🚀 서비스 출시 | 웹 배포와 Google Play 앱 출시 |
| 초기 코드 제작 | AI를 활용한 웹·앱 및 기존 예약·결제 기능 제작 |
| 🧑‍💻 백엔드 직접 개발 | Supabase 인증, 날짜별 전시 정원 검사, 토스 결제 승인, 운영자 수락·거절과 전액 환불 |

---

## 2. 예약·결제 API 🎟️

모든 API는 `Authorization: Bearer <access_token>`으로 인증합니다. 서버가 Supabase에서 확인한 사용자 ID를 기준으로 본인 예약과 가게 운영 권한을 판단합니다.

| 메서드 | 경로 | 처리 내용 |
| --- | --- | --- |
| GET | `/auth/me` | 로그인한 사용자의 ID와 이메일을 반환합니다. |
| GET | `/booking` | 로그인한 작가의 예약 목록을 반환합니다. |
| POST | `/booking` | 본인 작품과 공간의 날짜별 정원을 확인하고, 주문번호와 총액이 담긴 대기 예약을 생성합니다. |
| POST | `/payment/pay` | 본인 주문의 저장 금액과 요청 금액을 대조한 뒤 토스에 승인을 요청하고 결제 결과를 기록합니다. |
| POST | `/booking/:id/accept` | 해당 가게 운영자가 결제된 대기 예약을 수락하면 예약을 확정합니다. |
| POST | `/booking/:id/reject` | 해당 가게 운영자가 거절하면 토스에 전액 취소를 요청하고, 취소를 확인한 뒤 예약과 결제 상태를 갱신합니다. |

### 예약과 결제가 처리되는 기준

- **전시 정원**은 공간별·날짜별로 계산합니다. 예약 한 건은 작품 한 점이며, 신청 기간 중 하루라도 정원이 찼으면 예약을 받지 않습니다. 취소된 예약은 집계에서 제외합니다.
- **예약 총액**은 서버에 저장된 공간 일일 요금으로 계산합니다. 시작일과 종료일을 모두 포함하고 수수료 10%를 더해 원 단위로 반올림합니다. 일일 10,000원인 공간을 이틀 예약하면 총 22,000원입니다.
- **결제 완료와 전시 확정**은 시점이 다릅니다. 토스 승인 뒤에는 결제만 `paid`가 되고 예약은 `pending`으로 남습니다. 운영자가 수락하면 예약이 `confirmed`가 되고, 거절하면 전액 취소를 확인한 뒤 예약과 결제 모두 `cancelled`가 됩니다.

[예약 서비스 코드](./src/booking/booking.service.ts) · [결제 서비스 코드](./src/payment/payment.service.ts)

---

## 3. 비즈니스 모델과 특허 출원 📄

작가에게는 작품을 전시할 공간을, 공간 운영자에게는 사용하지 않는 벽면을 전시에 활용할 수 있는 기회를 제공하는 모델입니다.
공간 탐색부터 작품 선택, 예약·결제, 운영자의 예약 관리까지 하나의 서비스로 연결했습니다.

| 항목 | 내용 |
| --- | --- |
| 💡 발명 명칭 | **유휴 벽면 공간 전시 매칭 및 임대 중개 시스템 및 그 방법** |
| 🔖 출원번호 | 제10-2025-0146968호 |
| 📄 상태 | 특허 출원 |

---

## 4. 출시 서비스와 주요 기능 ✨

| 구분 | 상태 | 링크 |
| --- | --- | --- |
| 🌐 웹 | ✅ 출시 완료 | [withart.vercel.app](https://withart.vercel.app) |
| 📱 Android 앱 | ✅ Google Play 출시 완료 | [Google Play에서 보기](https://play.google.com/store/apps/details?id=com.withart.service&hl=ko) |
| ⚙️ NestJS 백엔드 | 🚧 개발·이전 진행 중 | [wallspace-server](https://github.com/danpung12/wallspace-server) |

작가와 공간 운영자는 출시된 웹·앱에서 다음 기능을 이용할 수 있습니다.

| 기능 | 설명 |
| --- | --- |
| 🗺️ 지도 기반 공간 탐색 | 지역과 지도를 통해 전시 가능한 공간을 확인합니다. |
| 🖼️ 작품 선택·전시 예약 | 전시할 작품과 기간을 선택해 공간 이용을 신청합니다. |
| 💳 결제 | 토스페이먼츠를 통해 예약 결제를 진행합니다. |
| 🏠 공간 등록 | 공간 운영자가 전시에 사용할 공간을 등록합니다. |
| 📅 예약 관리 | 공간 운영자가 예약 신청을 확인하고 승인·거절합니다. |

---

## 5. 기술 스택 🛠️

### 직접 개발한 NestJS 백엔드 🧑‍💻

[![NestJS 11](https://img.shields.io/badge/NestJS%2011-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)](https://nestjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma 8 RC](https://img.shields.io/badge/Prisma%208%20RC-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Supabase Auth](https://img.shields.io/badge/Supabase%20Auth-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/docs/guides/auth)
[![Toss Payments](https://img.shields.io/badge/Toss%20Payments-0064FF?style=for-the-badge)](https://docs.tosspayments.com/)
[![GitHub Actions](https://img.shields.io/badge/GitHub%20Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)](./.github/workflows/build.yml)

Prisma로 기존 PostgreSQL의 공간·작품·예약 데이터를 조회하고 갱신합니다. GitHub Actions는 push와 pull request마다 Node.js 24에서 의존성을 설치하고 NestJS 빌드를 검사합니다.

### 기존 출시 서비스 · AI 활용 제작

#### Frontend 🖥️

[![Next.js](https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Zustand](https://img.shields.io/badge/Zustand-443E38?style=for-the-badge)](https://zustand.docs.pmnd.rs/)
[![TanStack Query](https://img.shields.io/badge/TanStack%20Query-FF4154?style=for-the-badge&logo=reactquery&logoColor=white)](https://tanstack.com/query)

#### Mobile 📱

[![React Native](https://img.shields.io/badge/React%20Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://reactnative.dev/)
[![Expo](https://img.shields.io/badge/Expo-000020?style=for-the-badge&logo=expo&logoColor=white)](https://expo.dev/)
[![React Native WebView](https://img.shields.io/badge/React%20Native%20WebView-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://github.com/react-native-webview/react-native-webview)

앱은 React Native WebView로 웹 서비스를 연결하는 구조입니다.

#### Database · Payment · Deploy ☁️

[![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Toss Payments](https://img.shields.io/badge/Toss%20Payments-0064FF?style=for-the-badge)](https://docs.tosspayments.com/)
[![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://vercel.com/)

---

## 6. 남은 작업 🎯

- 📅 마지막 한 자리에 동시에 예약 요청이 들어와도 정원이 초과되지 않도록 보완합니다.
- 💳 토스 승인·취소는 성공했지만 DB 저장이 실패한 경우의 복구와 중복 요청 처리를 추가합니다.
- 🧪 예약 정원, 금액 불일치, 거절 후 전액 취소 시나리오를 자동 테스트로 검증합니다.
- 🔄 출시한 웹·앱의 예약·결제 요청을 새 API로 전환합니다.

---

## 7. 출시 과정에서 다룬 문제 🔍

### Vercel 배포 후 토스 결제 오류 💳

기존 웹 서비스를 출시할 때 로컬에서는 동작하던 결제가 Vercel 배포 후 결제창 진입과 인증 단계에서 실패했습니다.
연동 방식에 맞지 않는 API 키, 이전 환경변수 참조, 결제 인가된 상점과 사용한 키의 불일치를 확인했습니다.

연동 키와 환경변수 참조를 정리하고 인가된 상점의 키로 재배포한 뒤, 프로덕션에서 최종 결제 승인까지 확인했습니다.

- 📝 [토스 결제 오류 해결 기록](https://eunchong-ing.tistory.com/18)

---

## 8. 저장소 구조 📁

```text
wallspace-server/
├─ .github/workflows/   # push·pull request 빌드 검사
├─ src/
│  ├─ auth/             # Supabase 토큰 검증과 내 계정 조회
│  ├─ booking/          # 예약 조회·생성, 운영자 수락·거절과 전액 취소
│  ├─ payment/          # 주문·금액 검증, 토스 승인과 결제 결과 저장
│  ├─ prisma/           # 기존 DB 계약·타입과 DB 연결 관리
│  ├─ app.module.ts
│  └─ main.ts
├─ test/                # E2E 테스트 기본 구성
├─ docs/assets/         # README 이미지
├─ prisma.config.ts
└─ package.json
```
