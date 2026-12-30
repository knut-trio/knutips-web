package com.knutips.member;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface SavedTipRepository extends JpaRepository<SavedTip, SavedTip.Key> {

	// 저장함에는 나중에 저장한 것부터 보여 준다
	@Query("""
			select saved.key.tipId from SavedTip saved where saved.key.memberId = :memberId
			order by saved.savedAt desc, saved.key.tipId""")
	List<String> findTipIds(Long memberId);

	// 이미 저장한 것이면 처음 저장한 때를 그대로 둔다
	@Modifying
	@Query(nativeQuery = true, value = """
			insert into saved_tip (member_id, tip_id, saved_at) values (:memberId, :tipId, :now)
			on duplicate key update tip_id = saved_tip.tip_id""")
	void save(Long memberId, String tipId, Instant now);

	@Modifying
	@Query("delete from SavedTip saved where saved.key.memberId = :memberId and saved.key.tipId = :tipId")
	void remove(Long memberId, String tipId);

}
