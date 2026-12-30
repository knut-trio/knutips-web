package com.knutips.member;

import java.time.Instant;

import jakarta.persistence.Embeddable;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;

@Entity
class SavedTip {

	@EmbeddedId
	private Key key;

	private Instant savedAt;

	protected SavedTip() {
	}

	@Embeddable
	record Key(Long memberId, String tipId) {
	}

}
