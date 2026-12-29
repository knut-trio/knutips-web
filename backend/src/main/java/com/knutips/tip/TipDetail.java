package com.knutips.tip;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

// tips.json 의 상세 내용 하나. 화면의 TipDetail 타입(frontend/src/lib/data.ts)과 같은 모양이고, 없는 항목은 보내지 않는다
@JsonInclude(JsonInclude.Include.NON_NULL)
public record TipDetail(String place, String map, String time, Contact contact, String checked, List<Section> content,
		List<Place> places, List<Related> related, List<Link> links, String caution) {

	public record Contact(String name, String tel) {
	}

	@JsonInclude(JsonInclude.Include.NON_NULL)
	public record Section(String title, List<String> items) {
	}

	public record Place(String name, String map) {
	}

	public record Related(String name, String id) {
	}

	public record Link(String name, String url) {
	}

}
