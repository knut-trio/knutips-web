package com.knutips.member;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;

// 로그인한 기기 하나
@Entity
class LoginSession {

	@Id
	@Column(columnDefinition = "char(64)")
	private String tokenHash;

	private Long memberId;

	private Instant expiresAt;

	protected LoginSession() {
	}

	LoginSession(String tokenHash, Long memberId, Instant expiresAt) {
		this.tokenHash = tokenHash;
		this.memberId = memberId;
		this.expiresAt = expiresAt;
	}

	Long getMemberId() {
		return memberId;
	}

}
