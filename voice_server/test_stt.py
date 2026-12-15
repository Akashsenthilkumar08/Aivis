"""
Unit tests for STT transcript spacing fixes.
Tests English, Tamil, and mixed-language text handling.
"""

import unittest
from dataclasses import dataclass
from typing import List


@dataclass
class MockSegment:
    """Mock Whisper segment with text field."""
    text: str


def normalize_transcript(segments: List[MockSegment]) -> str:
    """
    Join Whisper segments correctly.
    Whisper tokens already include leading spaces, so join with ""
    then collapse repeated whitespace.
    """
    text_out = "".join(s.text for s in segments)
    text_out = " ".join(text_out.split()).strip()
    return text_out


class TestSTTSpacing(unittest.TestCase):
    """Test transcript spacing for various languages."""
    
    def test_english_basic(self):
        """Test basic English sentence with Whisper-style spacing."""
        segments = [
            MockSegment("Hey"),
            MockSegment(" can"),
            MockSegment(" you"),
            MockSegment(" open"),
            MockSegment(" YouTube"),
        ]
        result = normalize_transcript(segments)
        self.assertEqual(result, "Hey can you open YouTube")
    
    def test_tamil_basic(self):
        """Test Tamil text with proper spacing."""
        segments = [
            MockSegment("வணக்கம்"),
            MockSegment(" நான்"),
            MockSegment(" தமிழ்"),
        ]
        result = normalize_transcript(segments)
        self.assertEqual(result, "வணக்கம் நான் தமிழ்")
    
    def test_mixed_english_tamil(self):
        """Test mixed English and Tamil text."""
        segments = [
            MockSegment("Hello"),
            MockSegment(" YouTube"),
            MockSegment(" இல்"),
            MockSegment(" search"),
        ]
        result = normalize_transcript(segments)
        self.assertEqual(result, "Hello YouTube இல் search")
    
    def test_tamil_full_sentence(self):
        """Test longer Tamil sentence."""
        segments = [
            MockSegment("தமிழ்"),
            MockSegment(" படம்"),
            MockSegment(" தேடுங்கள்"),
        ]
        result = normalize_transcript(segments)
        self.assertEqual(result, "தமிழ் படம் தேடுங்கள்")
    
    def test_extra_whitespace_removal(self):
        """Test that extra whitespace is collapsed."""
        segments = [
            MockSegment("Hey  "),
            MockSegment("  there"),
            MockSegment("   friend"),
        ]
        result = normalize_transcript(segments)
        self.assertEqual(result, "Hey there friend")
    
    def test_single_word(self):
        """Test single word input."""
        segments = [MockSegment("Hello")]
        result = normalize_transcript(segments)
        self.assertEqual(result, "Hello")
    
    def test_empty_segments(self):
        """Test handling of empty segments."""
        segments = [
            MockSegment("Hello"),
            MockSegment(""),
            MockSegment(" world"),
        ]
        result = normalize_transcript(segments)
        self.assertEqual(result, "Hello world")
    
    def test_punctuation_spacing(self):
        """Test that punctuation spacing is preserved."""
        segments = [
            MockSegment("Hello"),
            MockSegment(","),
            MockSegment(" how"),
            MockSegment(" are"),
            MockSegment(" you"),
            MockSegment("?"),
        ]
        result = normalize_transcript(segments)
        # Note: punctuation may not have leading space in Whisper output
        self.assertEqual(result, "Hello, how are you?")
    
    def test_tamil_punctuation(self):
        """Test Tamil with Tamil punctuation (।)."""
        segments = [
            MockSegment("வணக்கம்"),
            MockSegment("।"),
            MockSegment(" நன்றி"),
        ]
        result = normalize_transcript(segments)
        self.assertEqual(result, "வணக்கம்। நன்றி")
    
    def test_code_mixed_tamil_english(self):
        """Test code-mixed Tamil and English (common in Indian speech)."""
        segments = [
            MockSegment("Hey"),
            MockSegment(" YouTube"),
            MockSegment(" இல்"),
            MockSegment(" Google"),
            MockSegment(" Google"),
            MockSegment(" Panni"),
            MockSegment(" Parthen"),
            MockSegment(" Ulagathile"),
            MockSegment(" தேடுங்கள்"),
        ]
        result = normalize_transcript(segments)
        expected = "Hey YouTube இல் Google Google Panni Parthen Ulagathile தேடுங்கள்"
        self.assertEqual(result, expected)
    
    def test_numbers_in_text(self):
        """Test numbers mixed with text."""
        segments = [
            MockSegment("Buy"),
            MockSegment(" earbuds"),
            MockSegment(" under"),
            MockSegment(" 2000"),
            MockSegment(" rupees"),
        ]
        result = normalize_transcript(segments)
        self.assertEqual(result, "Buy earbuds under 2000 rupees")


if __name__ == "__main__":
    # Run tests
    unittest.main(verbosity=2)
