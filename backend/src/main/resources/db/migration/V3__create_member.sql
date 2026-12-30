create table member (
    id         bigint       not null auto_increment primary key,
    google_sub varchar(255) character set ascii collate ascii_bin not null unique comment '구글이 계정마다 정한 번호. 이메일과 이름은 저장하지 않는다',
    status     varchar(20)  null comment '재학생, 휴학생 등. StudentStatus',
    grade      int          null,
    department varchar(30)  null,
    entry_year int          null comment '입학한 해. 23학번이면 2023',
    interests  json         null comment '고른 관심 주제. 아직 고르지 않았으면 null',
    joined_at  datetime(6)  not null
);

create table login_session (
    token_hash char(64) character set ascii collate ascii_bin not null primary key comment '쿠키 값을 SHA-256 으로 바꾼 것. 표가 새어 나가도 로그인할 수 없다',
    member_id  bigint      not null,
    expires_at datetime(6) not null,
    index idx_login_session_expires_at (expires_at),
    foreign key (member_id) references member (id) on delete cascade
);

create table saved_tip (
    member_id bigint      not null,
    tip_id    varchar(50) not null comment '꿀팁 원본이 바뀌어도 저장한 것은 남도록 tip 표와 묶지 않는다',
    saved_at  datetime(6) not null,
    primary key (member_id, tip_id),
    foreign key (member_id) references member (id) on delete cascade
);
