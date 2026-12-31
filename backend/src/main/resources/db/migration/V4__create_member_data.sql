create table member_data (
    member_id  bigint      not null,
    name       varchar(40) character set ascii collate ascii_bin not null comment 'village(사과마을), readMail(읽은 중요 공지), seenPicks(이미 본 추천 공지), chat.번호(챗봇 대화 하나)',
    value      mediumtext  not null comment '화면이 쓰는 JSON 그대로. json 칸은 이름의 순서를 바꾸기 때문에 쓰지 않는다',
    updated_at datetime(6) not null,
    primary key (member_id, name),
    foreign key (member_id) references member (id) on delete cascade
);
