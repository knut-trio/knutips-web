package com.knutips.member;

import java.time.Instant;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

interface LoginSessionRepository extends JpaRepository<LoginSession, String> {

	Optional<LoginSession> findByTokenHashAndExpiresAtAfter(String tokenHash, Instant now);

	@Transactional
	@Modifying
	@Query("delete from LoginSession session where session.expiresAt <= :now")
	void deleteExpired(Instant now);

	@Modifying
	@Query("delete from LoginSession session where session.tokenHash = :tokenHash")
	void delete(String tokenHash);

}
