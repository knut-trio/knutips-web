package com.knutips.friend;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface FriendshipRepository extends JpaRepository<Friendship, Long> {

	// 나중에 사귄 친구부터 보여 준다. 학과는 공개한 친구 것만 준다
	@Query("""
			select friendship.id as id, profile.memberId as memberId, profile.nickname as nickname,
				case when profile.showDepartment = true then member.department end as department
			from Friendship friendship
			join FriendProfile profile on (friendship.lowId = :memberId and profile.memberId = friendship.highId)
				or (friendship.highId = :memberId and profile.memberId = friendship.lowId)
			join Member member on member.id = profile.memberId
			where friendship.lowId = :memberId or friendship.highId = :memberId
			order by friendship.madeAt desc, friendship.id desc""")
	List<Row> findFriends(Long memberId);

	boolean existsByLowIdAndHighId(Long lowId, Long highId);

	// 서로 동시에 찍어도 한 쌍만 생긴다
	@Modifying
	@Query(nativeQuery = true, value = """
			insert into friendship (low_id, high_id, made_at) values (:lowId, :highId, :now)
			on duplicate key update low_id = friendship.low_id""")
	void save(Long lowId, Long highId, Instant now);

	// 다른 사람들의 친구 관계는 지우지 못한다
	@Modifying
	@Query("""
			delete from Friendship friendship where friendship.id = :id
			and (friendship.lowId = :memberId or friendship.highId = :memberId)""")
	void remove(Long id, Long memberId);

	interface Row {

		Long getId();

		Long getMemberId();

		String getNickname();

		String getDepartment();

	}

}
