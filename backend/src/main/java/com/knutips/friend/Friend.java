package com.knutips.friend;

/**
 * 친구 목록의 한 줄
 *
 * @param id 친구 관계의 번호. 친구를 끊을 때 쓴다
 * @param department 친구가 공개하지 않았거나 넣지 않았으면 null 이다
 */
record Friend(Long id, String nickname, String department) {
}
