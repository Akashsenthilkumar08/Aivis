import os, random, re, io
from flask import Flask, render_template, request, redirect, url_for, flash
from werkzeug.utils import secure_filename
from PyPDF2 import PdfReader

app = Flask(__name__)
app.config['SECRET_KEY'] = 'super-secret-key'  # change for production
app.config['MAX_CONTENT_LENGTH'] = 10 * 1024 * 1024  # 10 MB limit
ALLOWED_EXT = {'pdf'}

def allowed_file(filename: str) -> bool:
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXT

def extract_text(file_stream) -> str:
    reader = PdfReader(file_stream)
    text = []
    for page in reader.pages:
        text.append(page.extract_text() or "")
    return "\n".join(text)

def generate_quiz(text: str, qcount: int = 5):
    # Split into sentences (very naive)
    sentences = re.split(r'(?<=[.!?])\s+', text.strip())
    sentences = [s for s in sentences if len(s.split()) > 6]
    if not sentences:
        return []
    chosen = random.sample(sentences, min(qcount, len(sentences)))
    quiz = []
    for sent in chosen:
        words = re.findall(r"\b\w{5,}\b", sent)  # words with 5+ chars
        if not words:
            continue
        word = random.choice(words)
        blank = '_' * len(word)
        question = sent.replace(word, blank, 1)
        quiz.append({"question": question, "answer": word})
    return quiz

@app.route('/', methods=['GET', 'POST'])
def index():
    quiz = None
    if request.method == 'POST':
        if 'pdf_file' not in request.files:
            flash('No file part', 'error')
            return redirect(request.url)
        file = request.files['pdf_file']
        if file.filename == '':
            flash('No selected file', 'error')
            return redirect(request.url)
        if file and allowed_file(file.filename):
            try:
                # Read PDF directly from memory
                file_stream = io.BytesIO(file.read())
                raw_text = extract_text(file_stream)
                if not raw_text.strip():
                    flash('Could not extract any text from the PDF.', 'error')
                else:
                    quiz = generate_quiz(raw_text)
                    if not quiz:
                        flash('Not enough content to generate a quiz.', 'error')
            except Exception as e:
                flash(f'Error processing PDF: {e}', 'error')
        else:
            flash('Invalid file type. Only PDFs are allowed.', 'error')
    return render_template('index.html', quiz=quiz)

if __name__ == '__main__':
    # Enable debug mode for development; remove in production
    app.run(debug=True)
