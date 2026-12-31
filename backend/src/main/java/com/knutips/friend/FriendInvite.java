package com.knutips.friend;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;

// 지금 쓸 수 있는 내 QR
@Entity
class FriendInvite {

	@Id
	private Long memberId;

	@Column(columnDefinition = "char(64)")
	private String codeHash;

	private Instant expiresAt;

	protected FriendInvite() {
	}

	Long getMemberId() {
		return memberId;
	}

}
