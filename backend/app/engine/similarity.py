"""Deterministic NLP similarity, tokenization, and claim extraction utilities.

Uses reproducible mathematical formulations (TF-IDF + char n-gram cosine similarity,
ROUGE-L LCS F1, token Jaccard, and structured entity/number/negation extraction)
with zero random embeddings so every evaluation is 100% reproducible.
"""

import math
import re
from collections import Counter
from typing import Dict, List, Set, Tuple

import numpy as np

STOPWORDS: Set[str] = {
    "a", "an", "and", "are", "as", "at", "be", "been", "being", "by", "can", "could",
    "did", "do", "does", "for", "from", "had", "has", "have", "he", "her", "here",
    "hers", "him", "his", "how", "i", "if", "in", "into", "is", "it", "its", "just",
    "may", "might", "more", "most", "must", "my", "no", "not", "of", "on", "or",
    "other", "our", "out", "over", "said", "same", "she", "should", "so", "some",
    "such", "than", "that", "the", "their", "them", "then", "there", "these", "they",
    "this", "those", "through", "to", "too", "under", "up", "very", "was", "we",
    "were", "what", "when", "where", "which", "while", "who", "will", "with", "would",
    "you", "your",
}

NEGATION_WORDS: Set[str] = {
    "not", "no", "never", "neither", "nor", "none", "nothing", "nowhere",
    "cannot", "can't", "won't", "don't", "doesn't", "didn't", "isn't", "aren't",
    "wasn't", "weren't", "hasn't", "haven't", "hadn't", "shouldn't", "wouldn't",
    "couldn't", "without", "lack", "lacks", "absent", "false", "incorrect", "unable",
}


def tokenize(text: str, remove_stopwords: bool = False) -> List[str]:
    """Lowercase alphanumeric tokenization."""
    tokens = re.findall(r"[a-z0-9]+(?:['’-][a-z0-9]+)?", text.lower())
    if remove_stopwords:
        return [t for t in tokens if t not in STOPWORDS]
    return tokens


def char_ngrams(text: str, n: int = 3) -> Counter:
    """Extract character n-grams for morphological / paraphrase robustness."""
    cleaned = re.sub(r"\s+", " ", text.lower().strip())
    if len(cleaned) < n:
        return Counter([cleaned]) if cleaned else Counter()
    return Counter(cleaned[i : i + n] for i in range(len(cleaned) - n + 1))


def cosine_from_counters(c1: Counter, c2: Counter) -> float:
    """Compute exact cosine similarity between two sparse frequency Counters."""
    if not c1 or not c2:
        return 0.0
    shared = set(c1.keys()) & set(c2.keys())
    if not shared:
        return 0.0
    dot = sum(c1[k] * c2[k] for k in shared)
    norm1 = math.sqrt(sum(v * v for v in c1.values()))
    norm2 = math.sqrt(sum(v * v for v in c2.values()))
    if norm1 == 0.0 or norm2 == 0.0:
        return 0.0
    return float(max(0.0, min(1.0, dot / (norm1 * norm2))))


def tfidf_cosine(text_a: str, text_b: str, corpus_extra: List[str] | None = None) -> float:
    """Compute deterministic TF-IDF cosine similarity between two texts."""
    docs = [text_a, text_b] + (corpus_extra or [])
    tokenized_docs = [tokenize(d, remove_stopwords=True) or tokenize(d) for d in docs]
    if not tokenized_docs[0] or not tokenized_docs[1]:
        return 0.0

    n_docs = len(tokenized_docs)
    df: Counter = Counter()
    for doc_tokens in tokenized_docs:
        df.update(set(doc_tokens))

    vocab = sorted(df.keys())
    idx = {term: i for i, term in enumerate(vocab)}

    def vectorize(tokens: List[str]) -> np.ndarray:
        vec = np.zeros(len(vocab), dtype=np.float64)
        counts = Counter(tokens)
        total = max(len(tokens), 1)
        for term, count in counts.items():
            tf = count / total
            idf = math.log((1.0 + n_docs) / (1.0 + df[term])) + 1.0
            vec[idx[term]] = tf * idf
        norm = np.linalg.norm(vec)
        return vec / norm if norm > 0 else vec

    v1 = vectorize(tokenized_docs[0])
    v2 = vectorize(tokenized_docs[1])
    return float(max(0.0, min(1.0, float(np.dot(v1, v2)))))


def rouge_l_f1(text_a: str, text_b: str) -> float:
    """Compute token-level ROUGE-L F1 score via Longest Common Subsequence."""
    a = tokenize(text_a)
    b = tokenize(text_b)
    if not a or not b:
        return 0.0
    # Bound sequence length for O(n*m) efficiency on long documents
    a = a[:250]
    b = b[:250]
    m, n = len(a), len(b)
    prev = [0] * (n + 1)
    for i in range(1, m + 1):
        curr = [0] * (n + 1)
        ai = a[i - 1]
        for j in range(1, n + 1):
            if ai == b[j - 1]:
                curr[j] = prev[j - 1] + 1
            else:
                curr[j] = prev[j] if prev[j] >= curr[j - 1] else curr[j - 1]
        prev = curr
    lcs = prev[n]
    if lcs == 0:
        return 0.0
    prec = lcs / m
    rec = lcs / n
    return float((2 * prec * rec) / (prec + rec))


def hybrid_similarity(text_a: str, text_b: str, context: str = "") -> float:
    """Deterministic multi-signal semantic & lexical similarity in [0, 1].

    Combines TF-IDF cosine (0.45), character 3-gram cosine (0.30), and ROUGE-L F1 (0.25).
    """
    if not text_a.strip() or not text_b.strip():
        return 0.0
    corpus = [context] if context.strip() else []
    tf_cos = tfidf_cosine(text_a, text_b, corpus_extra=corpus)
    c_cos = cosine_from_counters(char_ngrams(text_a, 3), char_ngrams(text_b, 3))
    rl = rouge_l_f1(text_a, text_b)
    score = 0.45 * tf_cos + 0.30 * c_cos + 0.25 * rl
    return float(max(0.0, min(1.0, score)))


def split_sentences(text: str) -> List[str]:
    """Split text into clean, meaningful sentences/clauses for claim analysis."""
    if not text or not text.strip():
        return []
    # Protect common abbreviations and decimal numbers from naive splitting
    protected = re.sub(r"(\d)\.(\d)", r"\1<DOT>\2", text.strip())
    protected = re.sub(r"\b(Dr|Mr|Mrs|Ms|Prof|e\.g|i\.e|vs|Fig|No)\.", r"\1<DOT>", protected)
    raw_parts = re.split(r"(?<=[.!?])\s+|\n+", protected)
    sentences = []
    for part in raw_parts:
        s = part.replace("<DOT>", ".").strip(" -\t\r\n")
        if len(tokenize(s)) >= 3:
            sentences.append(s)
    if not sentences and text.strip():
        sentences = [text.strip()]
    return sentences


def extract_numbers_and_dates(text: str) -> Set[str]:
    """Extract normalized numbers, percentages, currencies, and 4-digit years."""
    matches = re.findall(r"(?:\$|€|£)?\d+(?:,\d{3})*(?:\.\d+)?%?", text)
    normalized = set()
    for m in matches:
        clean = m.replace(",", "").strip()
        if clean:
            normalized.add(clean)
    return normalized


def extract_named_entities(text: str) -> Set[str]:
    """Extract capitalized proper-noun phrases and technical acronyms."""
    entities: Set[str] = set()
    # Multi-word capitalized phrases not purely at start, plus acronyms like HTTP, SQL, FDA
    for m in re.findall(r"\b(?:[A-Z][a-zA-Z0-9-]{1,}(?:\s+[A-Z][a-zA-Z0-9-]{1,})*)\b", text):
        if m.lower() not in STOPWORDS and len(m) > 2:
            entities.add(m.lower())
    for acr in re.findall(r"\b[A-Z]{2,8}\b", text):
        entities.add(acr.lower())
    return entities


def extract_content_keywords(text: str) -> Set[str]:
    """Extract non-stopword content tokens of length >= 3."""
    return {t for t in tokenize(text, remove_stopwords=True) if len(t) >= 3}


def has_negation(text: str) -> bool:
    """Detect presence of explicit negation cues in a sentence."""
    tokens = set(re.findall(r"[a-z']+", text.lower()))
    return bool(tokens & NEGATION_WORDS)


def compute_confidence_interval(scores: List[float], z: float = 1.96) -> Tuple[float, float]:
    """Compute bounded 95% confidence interval around the sample mean."""
    if not scores:
        return (0.0, 0.0)
    if len(scores) == 1:
        val = float(scores[0])
        return (val, val)
    arr = np.array(scores, dtype=np.float64)
    mean = float(np.mean(arr))
    std = float(np.std(arr, ddof=1))
    margin = z * (std / math.sqrt(len(arr)))
    return (round(max(0.0, mean - margin), 4), round(min(1.0, mean + margin), 4))
