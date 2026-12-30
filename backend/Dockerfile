# 꿀팁 원본이 frontend/ 에 있어서 레포 맨 위에서 만든다: docker build -f backend/Dockerfile .
# 1단계: 실행 파일 만들기
FROM eclipse-temurin:21-jdk AS build
WORKDIR /app/backend
COPY backend/gradlew backend/build.gradle backend/settings.gradle ./
COPY backend/gradle gradle
RUN ./gradlew dependencies --configuration runtimeClasspath
COPY backend/src src
COPY frontend/public/data ../frontend/public/data
RUN ./gradlew bootJar

# 2단계: 실행 파일만 담기
FROM eclipse-temurin:21-jre
LABEL org.opencontainers.image.source=https://github.com/knut-trio/knutips-web
COPY --from=build /app/backend/build/libs/backend.jar /app.jar
USER nobody
CMD ["java", "-jar", "/app.jar"]
