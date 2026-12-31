package com.knutips.friend;

import java.time.Instant;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface FriendInviteRepository extends JpaRepository<FriendInvite, Long> {

	Optional<FriendInvite> findByCodeHashAndExpiresAtAfter(String codeHash, Instant now);

	@Modifying
	@Query(nativeQuery = true, value = """
			insert into friend_invite (member_id, code_hash, expires_at) values (:memberId, :codeHash, :expiresAt)
			on duplicate key update code_hash = :codeHash, expires_at = :expiresAt""")
	void save(Long memberId, String codeHash, Instant expiresAt);

}
