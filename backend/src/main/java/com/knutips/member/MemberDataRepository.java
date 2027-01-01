package com.knutips.member;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface MemberDataRepository extends JpaRepository<MemberData, MemberData.Key> {

	@Query("select data from MemberData data where data.key.memberId = :memberId order by data.key.name")
	List<MemberData> findAllOf(Long memberId);

	@Query("select data from MemberData data where data.key.memberId in :memberIds and data.key.name = 'village'")
	List<MemberData> findVillages(Collection<Long> memberIds);

	@Query("select count(data) from MemberData data where data.key.memberId = :memberId and data.key.name <> :name")
	long countOthers(Long memberId, String name);

	@Modifying
	@Query(nativeQuery = true, value = """
			insert into member_data (member_id, name, value, updated_at) values (:memberId, :name, :value, :now)
			on duplicate key update value = :value, updated_at = :now""")
	void save(Long memberId, String name, String value, Instant now);

	@Modifying
	@Query("delete from MemberData data where data.key.memberId = :memberId and data.key.name = :name")
	void remove(Long memberId, String name);

}
