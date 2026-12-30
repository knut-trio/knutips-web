package com.knutips.member;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param clientId 우리 앱의 구글 로그인 번호. 다른 앱에서 받은 로그인은 막는다
 * @param jwkSetUri 구글이 로그인에 한 서명을 확인할 때 쓰는 공개 열쇠 주소
 */
@ConfigurationProperties("knutips.google")
public record GoogleProperties(String clientId, String jwkSetUri) {
}
