package com.knutips.friend;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface FriendProfileRepository extends JpaRepository<FriendProfile, Long> {

	@Modifying
	@Query(nativeQuery = true, value = """
			insert into friend_profile (member_id, nickname, show_department) values (:memberId, :nickname, :showDepartment)
			on duplicate key update nickname = :nickname, show_department = :showDepartment""")
	void save(Long memberId, String nickname, boolean showDepartment);

}
