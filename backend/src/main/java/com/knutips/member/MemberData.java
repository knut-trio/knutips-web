package com.knutips.member;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;

// 서버는 뜻을 모르고 맡아 두기만 하는 회원의 내용. 사과마을, 챗봇 대화 등
@Entity
class MemberData {

	@EmbeddedId
	private Key key;

	@Column(name = "`value`", columnDefinition = "mediumtext")
	private String value;

	private Instant updatedAt;

	protected MemberData() {
	}

	Long getMemberId() {
		return key.memberId();
	}

	String getName() {
		return key.name();
	}

	String getValue() {
		return value;
	}

	@Embeddable
	record Key(Long memberId, String name) {
	}

}
