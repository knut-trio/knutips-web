package com.knutips.tip;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface TipRepository extends JpaRepository<Tip, String> {

	List<Tip> findAllByOrderByPosition();

	void deleteByIdNotIn(Collection<String> ids);

}
