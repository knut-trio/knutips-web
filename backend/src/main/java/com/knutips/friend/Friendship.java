package com.knutips.friend;

import java.time.Instant;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;

// 친구 한 쌍. 회원 번호가 작은 쪽을 lowId 에 둔다
@Entity
class Friendship {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	private Long lowId;

	private Long highId;

	private Instant madeAt;

	protected Friendship() {
	}

}
