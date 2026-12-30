package com.knutips.notice;

import java.time.LocalDate;
import java.util.List;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;

@Entity
public class Notice {

	@Id
	private long id;

	@Enumerated(EnumType.STRING)
	@Column(columnDefinition = "varchar(20)")
	private NoticeBoard board;

	private String title;

	private String department;

	private LocalDate postedOn;

	private LocalDate startsOn;

	private LocalDate endsOn;

	@Column(columnDefinition = "mediumtext")
	private String content;

	@JdbcTypeCode(SqlTypes.JSON)
	private List<String> attachments;

	protected Notice() {
	}

	public Notice(long id, NoticeBoard board, String title, String department, LocalDate postedOn, LocalDate startsOn,
			LocalDate endsOn, String content, List<String> attachments) {
		this.id = id;
		this.board = board;
		this.title = title;
		this.department = department;
		this.postedOn = postedOn;
		this.startsOn = startsOn;
		this.endsOn = endsOn;
		this.content = content;
		this.attachments = attachments;
	}

	public long getId() {
		return id;
	}

	public NoticeBoard getBoard() {
		return board;
	}

	public String getTitle() {
		return title;
	}

	public String getDepartment() {
		return department;
	}

	public LocalDate getPostedOn() {
		return postedOn;
	}

	public LocalDate getStartsOn() {
		return startsOn;
	}

	public LocalDate getEndsOn() {
		return endsOn;
	}

	public String getContent() {
		return content;
	}

	public List<String> getAttachments() {
		return attachments;
	}

	public NoticeLabels readLabels() {
		return NoticeLabels.read(title, content, postedOn);
	}

}
