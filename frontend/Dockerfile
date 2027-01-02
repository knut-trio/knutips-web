# 1단계: 배포용 파일 만들기
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# 구글 로그인에 쓰는 앱 이름표. 비밀 값이 아니라 화면에 그대로 들어간다
ARG VITE_GOOGLE_CLIENT_ID
RUN npm run build

# 2단계: 만든 파일만 nginx 로 보여 주기
FROM nginx:alpine
LABEL org.opencontainers.image.source=https://github.com/knut-trio/knutips-web
COPY nginx.conf /etc/nginx/conf.d/default.conf
# 설정이 틀리면 화면이 켜지지 않는다. 배포하기 전에 여기서 멈춘다
RUN nginx -t
COPY --from=build /app/dist /usr/share/nginx/html
