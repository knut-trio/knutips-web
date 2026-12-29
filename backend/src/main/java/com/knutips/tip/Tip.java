package com.knutips.tip;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;

@Entity
public class Tip {

	@Id
	private String id;

	private int position;

	private String categoryId;

	private String categoryName;

	private String topicName;

	private String title;

	@JdbcTypeCode(SqlTypes.JSON)
	private TipDetail detail;

	protected Tip() {
	}

	public Tip(String id, int position, String categoryId, String categoryName, String topicName, String title,
			TipDetail detail) {
		this.id = id;
		this.position = position;
		this.categoryId = categoryId;
		this.categoryName = categoryName;
		this.topicName = topicName;
		this.title = title;
		this.detail = detail;
	}

	public String getId() {
		return id;
	}

	public String getCategoryId() {
		return categoryId;
	}

	public String getCategoryName() {
		return categoryName;
	}

	public String getTopicName() {
		return topicName;
	}

	public String getTitle() {
		return title;
	}

	public TipDetail getDetail() {
		return detail;
	}

}
