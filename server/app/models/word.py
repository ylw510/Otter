import time
import uuid

from sqlalchemy import Column, Index, Integer, String, Text

from app.db.database import Base


class Word(Base):
    __tablename__ = "words"
    __table_args__ = (Index("ix_words_owner_created_id", "user_id", "created_at", "id"),)

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String)
    word = Column(String, nullable=False, index=True)
    sentence = Column(Text)
    context_sentence = Column(Text)  # explicit context; may mirror sentence
    explanation = Column(Text)
    translation = Column(Text)
    source_url = Column(String)
    source_title = Column(String)
    source_site = Column(String)
    created_at = Column(Integer, default=lambda: int(time.time() * 1000))
