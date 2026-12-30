package com.knutips.member;

import java.util.Set;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

// 화면이 보낸 로그인 정보가 정말 구글이 우리 앱에 준 것인지 본다
@Component
@EnableConfigurationProperties(GoogleProperties.class)
class GoogleLogin {

	private static final Set<String> ISSUERS = Set.of("https://accounts.google.com", "accounts.google.com");

	private final JwtDecoder jwtDecoder;

	private final String clientId;

	GoogleLogin(GoogleProperties properties) {
		// 서명(RS256)과 끝나는 시각은 decoder 가 확인한다
		this.jwtDecoder = NimbusJwtDecoder.withJwkSetUri(properties.jwkSetUri()).build();
		this.clientId = properties.clientId();
	}

	// 구글 계정 번호를 준다. 가짜이거나 끝난 로그인이면 401 이다
	String verify(String credential) {
		Jwt jwt = decode(credential);
		if (clientId.isBlank() || jwt.getAudience() == null || !jwt.getAudience().contains(clientId)
				|| !ISSUERS.contains(jwt.getClaimAsString("iss")) || jwt.getExpiresAt() == null || jwt.getSubject() == null
				|| jwt.getSubject().isBlank()) {
			throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
		}
		return jwt.getSubject();
	}

	private Jwt decode(String credential) {
		try {
			return jwtDecoder.decode(credential);
		}
		catch (BadJwtException e) {
			throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, null, e);
		}
		catch (JwtException e) {
			throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "구글의 공개 열쇠를 받지 못했다", e);
		}
	}

}
