package com.knutips.member;

import java.time.Instant;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

interface MemberRepository extends JpaRepository<Member, Long> {

	Optional<Member> findByGoogleSub(String googleSub);

	// 두 기기에서 동시에 처음 로그인해도 회원은 하나만 생긴다
	@Transactional
	@Modifying
	@Query(nativeQuery = true, value = """
			insert into member (google_sub, joined_at) values (:googleSub, :now)
			on duplicate key update google_sub = google_sub""")
	void join(String googleSub, Instant now);

	// 로그인 상태, 저장한 꿀팁, 맡긴 내용, 친구는 DB 가 함께 지운다(on delete cascade)
	@Modifying
	@Query("delete from Member member where member.id = :id")
	void leave(Long id);

}
