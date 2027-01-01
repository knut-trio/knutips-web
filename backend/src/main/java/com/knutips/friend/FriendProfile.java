package com.knutips.friend;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;

// 친구에게 보이는 나
@Entity
class FriendProfile {

	@Id
	private Long memberId;

	private String nickname;

	private boolean showDepartment;

	protected FriendProfile() {
	}

	String getNickname() {
		return nickname;
	}

	boolean isShowDepartment() {
		return showDepartment;
	}

}
