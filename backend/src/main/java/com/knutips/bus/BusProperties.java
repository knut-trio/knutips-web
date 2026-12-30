package com.knutips.bus;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param baseUrl 국토교통부 버스 정보(TAGO) 주소
 * @param key 공공데이터포털에서 받은 인증키. 비어 있으면 실시간을 주지 않는다
 */
@ConfigurationProperties("knutips.bus")
public record BusProperties(String baseUrl, String key) {
}
