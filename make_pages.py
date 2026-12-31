"""Generates the pages of the site in docs/, and the project pages (how it works, results, limitations,
next steps, team) in project-material/. Run: python make_pages.py

The site is a product: Home, Screening and History, plus a consent sheet and a privacy page that the footer links to.
The project pages are kept for the slides and the project report and are not published with the site."""
import os, re, shutil
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'docs')
PM = os.path.join(ROOT, 'project-material')
PM_PAGES = ['how-it-works', 'results', 'limitations', 'next-steps', 'team']

def page(fn, title, body, scripts='', project=False):
    if project:
        body = re.sub(r'href="(index|screening|history|consent|privacy)\.html"', r'href="../docs/\1.html"', body)
        nav = '<p class="small pmnav"><b>Project material.</b> For the slides and the report. Not part of the live site. &nbsp; ' + ' &middot; '.join(
            f'<a href="{n}.html">{n.replace("-", " ").capitalize()}</a>' for n in PM_PAGES) + '</p>'
        html = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} | Project material</title><link rel="stylesheet" href="../docs/css/style.css"></head>
<body><main><div class="wrap">
{nav}
{body}
</div></main></body></html>'''
        os.makedirs(PM, exist_ok=True)
        open(os.path.join(PM, fn), 'w', encoding='utf-8').write(html)
        return
    html = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} | Dyslexia Risk Screening</title>
<meta name="description" content="Screen a child for early signs of dyslexia from handwriting and eye movements, and send a report to a parent.">
<link rel="icon" href="icons/icon-192.png"><link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#061B3D"><link rel="apple-touch-icon" href="icons/apple-touch-icon.png"><link rel="preload" href="fonts/bricolage-grotesque-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="fonts/source-serif-4-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="css/style.css"></head>
<body><a class="skip" href="#main">Skip to the page</a><main id="main" tabindex="-1"><div class="wrap">
{body}
</div></main>
<script src="js/nav.js"></script><script src="js/i18n-data.js"></script><script src="js/i18n.js"></script>{scripts}
</body></html>'''
    open(os.path.join(OUT, fn), 'w', encoding='utf-8').write(html)

def ppage(fn, title, body):
    page(fn, title, body, project=True)

def fig(fn, cap, n):
    return f'<figure><img src="assets/{fn}" alt="{cap}" loading="lazy"><figcaption><b>Figure {n}.</b> {cap}</figcaption></figure>'

def table(head, rows, cap, num, ncols=()):
    th = ''.join(f'<th{" class=n" if i in ncols else ""}>{h}</th>' for i, h in enumerate(head))
    tr = ''.join('<tr>' + ''.join(f'<td{" class=n" if i in ncols else ""}>{c}</td>' for i, c in enumerate(r)) + '</tr>' for r in rows)
    return f'<div class="tablewrap"><table><thead><tr>{th}</tr></thead><tbody>{tr}</tbody></table></div><p class="tcap"><b>Table {num}.</b> {cap}</p>'

NOTICE = '<div class="notice"><b>Screening aid.</b> This tool does not give a diagnosis and is not a medical device. It has not been clinically validated yet. If you are worried about a child\'s reading or writing, speak to a teacher first.</div>'

# ---------------- Home
page('index.html', 'Home', f'''
<section class="hero">
<div>
<h1>Check for early signs of dyslexia from handwriting and eye movements</h1>
<p class="lead">Upload a child's handwritten letters and, if you have one, an eye-tracking recording. You get a clear report in about a minute, and you can email a copy to the child's parent or guardian.</p>
<p class="row"><a class="btn" href="screening.html">Start a screening</a> <a class="btn ghost" href="history.html">Open saved reports</a></p>
</div>
<div>
<div class="trace"><img src="assets/hero-trace.svg" alt="Fixation trace of one reader. Dots are fixations, lines show their order." width="560" height="300"></div>
<div class="tiles">
<figure><img src="assets/tile-normal.png" alt="A normal letter C, white strokes on black" width="32" height="32" loading="lazy"><figcaption>Normal</figcaption></figure>
<figure><img src="assets/tile-reversal.png" alt="A reversed letter, white strokes on black" width="32" height="32" loading="lazy"><figcaption>Reversal</figcaption></figure>
<figure><img src="assets/tile-corrected.png" alt="A letter with corrected strokes, white strokes on black" width="32" height="32" loading="lazy"><figcaption>Corrected</figcaption></figure>
</div>
<p class="tilenote">Top: where one reader's eyes went across a text. Bottom: the three kinds of letter the handwriting check sorts into.</p>
</div>
</section>
{NOTICE}
<h2>How a screening works</h2>
<div class="grid g3">
<div class="card"><h3>1. Add the child</h3><p>Enter the child's name (optional), a case code, age and sex. The code is what you use to find the child again later.</p></div>
<div class="card"><h3>2. Upload</h3><p>Add photos of 10 to 20 handwritten letters, or an eye-tracking file, or both. Pictures that are not a single letter are left out and you are told why.</p></div>
<div class="card"><h3>3. Get the report</h3><p>Read the result on screen, download the PDF, print it, or send it to a parent's email.</p></div>
</div>
<h2>What is in the report</h2>
<ul>
<li>A report number, the child's details, and the date.</li>
<li>A handwriting score for each letter and an average, with a map of what the model looked at.</li>
<li>An eye-tracking score and a plot of the reading path, if a recording was added.</li>
<li>A combined score when both inputs are used.</li>
<li>A plain-language result and a suggested next step, with a line for a teacher or professional to sign.</li>
</ul>
<h2>Your data</h2>
<p>Pictures and eye-tracking files stay on your device. Only the summary you choose to save is kept, in your own private account. Names and codes are hidden in the History list unless you choose to show them. Downloaded and emailed reports always show the full name. <a href="privacy.html">Read the privacy page</a>.</p>
<p class="row"><a class="btn" href="screening.html">Start a screening</a> <a class="btn ghost" href="consent.html">Print a consent sheet</a></p>
''')

# ---------------- Screening
QUIZ_QUESTIONS = ['Reads much more slowly than classmates of the same age.', 'Mixes up similar letters such as b and d, or p and q, when reading or writing.', 'Finds spelling very hard, or spells the same word in different ways.', 'Skips words, guesses words or loses the place while reading a line.', 'Avoids reading aloud, or gets upset when asked to.', 'Finds it hard to learn letter sounds or to hear rhymes.', 'Finds it hard to remember a sequence, such as the days of the week or the months.', 'Understands a story well when it is read out, but struggles to read it alone.', 'Handwriting is slow, untidy or uneven in size for the age.', 'A parent, brother or sister has had trouble with reading or spelling.']
QUIZ_ROWS = ''.join('<div class="qrow"><span id="qt%d">%s</span><select id="q%d" aria-labelledby="qt%d"><option value="-">Not answered</option><option value="1">Yes</option><option value="0">No</option></select></div>' % (i + 1, q, i + 1, i + 1) for i, q in enumerate(QUIZ_QUESTIONS))

page('screening.html', 'Screening', f'''
<h1>New screening</h1>
<p class="lead">Add the child's details, upload the handwriting or the eye-tracking file, and run the check. The models run in your browser, so your files are not sent anywhere.</p>
{NOTICE}
<div id="baselinenote" class="notice" style="display:none"><b>Demo models.</b> This site currently loads the baseline model set instead of the final one.</div>
<div class="panel">
<h3>1. Child details</h3>
<div class="fields5"><div><label for="childname">Child name (optional)</label><input id="childname" type="text" maxlength="60" autocomplete="off" placeholder="for example Ravi Kumar"></div>
<div><label for="childcode">Child code</label><input id="childcode" type="text" maxlength="20" autocomplete="off" placeholder="for example C-014"></div>
<div><label for="childage">Age in years</label><input id="childage" type="number" inputmode="numeric" min="6" max="12" step="1" required aria-describedby="agemsg"></div>
<div><label for="childsex">Sex</label><select id="childsex"><option value="">Not stated</option><option value="Female">Female</option><option value="Male">Male</option><option value="Other">Other</option></select></div>
<div><label for="childclass">Class or section (optional)</label><input id="childclass" type="text" maxlength="30" autocomplete="off" placeholder="for example 4B"></div>
<div class="note"><label for="childnote">Note (optional)</label><input id="childnote" type="text" maxlength="300" placeholder="for example: class 3, reads slowly"></div></div>
<p id="agemsg" class="small agemsg" role="status" aria-live="polite">This tool is for children aged 6 to 12. Enter the age to continue.</p>
<div class="fields2"><div><label for="screener">Your name (who is screening)</label><input id="screener" type="text" maxlength="60" autocomplete="name" placeholder="for example Ms. Anitha"></div>
<div><label for="org">School or organisation</label><input id="org" type="text" maxlength="80" autocomplete="organization" placeholder="for example ZP High School, Rajahmundry"></div></div>
<p class="small muted">Saved with each result, so it is clear who ran the screening. Your login email is added automatically. Both boxes are remembered on this device.</p>
<p class="small muted">Get a parent or guardian's permission first. <a href="consent.html">Print the consent sheet</a>. Nothing is stored unless you choose Save to history after the result. The name is optional. It is hidden in the History list unless you show it, and downloaded or emailed reports always carry it.</p>
<p class="small muted">Type the name in English letters so that it prints correctly in the PDF.</p>
</div>
<details class="panel" id="quizbox"><summary><b>Checklist from a parent or teacher (optional)</b></summary>
<p class="small muted">Ten yes or no questions. Leave a question as Not answered if you do not know. The questions were written by the team and are not a validated test. They are not part of the model scores. They only change the suggested next step when many signs are present.</p>
<div class="quizlist">{QUIZ_ROWS}</div></details>
<div class="grid g2">
<div class="panel">
<h3>2. Handwriting image</h3>
<label for="imgfile">Written letters (PNG or JPG). Choose 10 to 20 for a steadier result.</label>
<input id="imgfile" type="file" accept="image/*" multiple>
<p class="small"><label for="polarity" style="font-weight:400">Colours</label>
<select id="polarity"><option value="auto" selected>Detect automatically (recommended)</option><option value="asis">Use the picture as it is</option><option value="invert">Flip the colours</option></select></p>
<p class="small muted">The training images are mostly white strokes on a black background. The model sees the preview below, so check that it shows a clear light letter on black.</p>
<p id="polnote" class="small"></p>
<p id="imgerr" class="err small"></p>
<div id="rejnote" class="small rejnote" aria-live="polite"></div>
<label class="check small" id="overridebox" style="display:none"><input type="checkbox" id="overridepic"> <span>Score these pictures anyway</span></label>
<div id="qualnote" class="small" aria-live="polite"></div>
<div id="previewbox" style="display:none"><p class="small muted">What the model sees (32 by 32 pixels)</p><div id="thumbs" class="thumbs"></div></div>
</div>
<div class="panel">
<h3>3. Eye-tracking file</h3>
<label for="csvfile">Fixation data (CSV)</label>
<input id="csvfile" type="file" accept=".csv,text/csv">
<p class="small muted">Needs these columns: <code>duration_ms, fix_x, fix_y, disp_x, disp_y</code>, one row per fixation, in time order, with at least 2 rows. Durations must be above zero.</p>
<p id="csvinfo" class="small"></p>
<div id="csvwarn" class="small rejnote" aria-live="polite"></div>
<p id="csverr" class="err small"></p>
</div>
</div>
<p class="row"><button id="run" class="btn" disabled>Run the models</button> <span id="status" class="muted"></span></p>
<p id="modelinfo" class="small muted"></p>
<div id="results"></div>
''', '<script src="vendor/ort.wasm.min.js"></script><script src="vendor/jspdf.umd.min.js"></script><script src="js/core.js"></script><script src="js/report.js"></script><script src="js/share.js"></script><script src="js/scanpath.js"></script><script src="js/heatmap.js"></script><script src="js/firebase-config.js"></script><script src="js/store.js"></script><script src="js/app.js"></script>')

# ---------------- How it works
ppage('how-it-works.html', 'How it works', f'''
<h1>How it works</h1>
<p class="lead">Two separate models produce one score each. A small logistic regression layer combines them.</p>
{fig('fig1-flowchart.png','Hybrid CNN-LSTM dyslexia prediction pipeline.',1)}
<h2>The three parts</h2>
<div class="card"><h3>Handwriting branch (CNN)</h3>
<p>A small convolutional network reads a 32 by 32 grayscale image of a letter and sorts it into Normal, Reversal or Corrected. It was trained on the Isa et al. handwriting dataset of 208,372 images. The writing score is the chance of Reversal plus the chance of Corrected.</p></div>
<div class="card"><h3>Eye-tracking branch (LSTM)</h3>
<p>An LSTM reads the sequence of fixations from a reading task, up to 635 steps, and gives one score. It was trained on ETDD70: 70 Czech children and 210 reading sequences. The final version also receives six engineered features such as regression rate and saccade amplitude.</p></div>
<div class="card"><h3>Fusion layer</h3>
<p>A logistic regression takes the writing score and the reading score and returns a combined score.</p></div>
{fig('fig2-architecture.png','Layered system architecture of the hybrid CNN-LSTM pipeline.',2)}
<h2>What the demo expects</h2>
<ol class="steps">
<li><b>Handwriting:</b> one letter, cropped close. The training images are mostly white strokes on a black background, so by default the site detects a light background and flips the picture to match. The image is shrunk to 32 by 32 pixels, so thin pencil on a busy photo works poorly.</li>
<li><b>Eye tracking:</b> a CSV with the five columns named on the Screening page. The <code>_fixations.csv</code> files from ETDD70 already have them, along with extra columns that are ignored. Values are in the same units as the ETDD70 files. Webcam gaze is much noisier than the lab recordings the model learned from, so it is not supported.</li>
<li><b>Both inputs:</b> the combined score only appears when both are given.</li>
</ol>
<h2>Privacy by design</h2>
<p>The models run in your browser using ONNX Runtime Web. There is no server that receives your files, and nothing is stored.</p>
''')

# ---------------- Results
ppage('results.html', 'Results', f'''
<h1>Results</h1>
<p class="lead">All figures come from the project's own runs. Limits are stated next to the numbers they affect.</p>
<h2>Handwriting branch</h2>
{table(['Variant','Accuracy','Notes'],[['Baseline (no augmentation)','87.28%','Single run'],['v2 (with rotation)','86.07%','Rotation of 15 degrees, shift and zoom'],['v3 (without rotation)','87.63%','Shift and zoom only']],'CNN augmentation variants on the 56,723-image test set.',1,(1,))}
{fig('fig3-cnn-variants.png','CNN accuracy by augmentation variant.',3)}
<p>Rotation made the CNN worse. This task depends on the orientation of a letter, and a rotated letter can look like a reversal when it is not one. Over 12 runs (two sets of six, seeds 1 to 6), the v3 model averaged 88.41% (plus or minus 0.71%). The model running on this site is one earlier run of the same setup, which scored 87.63%.</p>
{table(['Class','Precision','Recall'],[['Normal','0.80','0.90'],['Reversal','0.91','0.82'],['Corrected','0.94','0.91']],'Per-class results for v3. Weighted F1 is 0.88.',2,(1,2))}
{fig('fig4-confusion.png','Confusion matrix of CNN v3 on the test set.',4)}
<h2>Eye-tracking branch</h2>
{table(['Evaluation','Accuracy','AUC'],[['Single-input LSTM, 5-fold stratified','73.8%','0.843'],['Dual-input LSTM, 5-fold stratified','79.5% &plusmn; 5.2%','0.882 &plusmn; 0.036'],['Dual-input LSTM, subject-independent (GroupKFold)','79.0% &plusmn; 6.4%','0.879 &plusmn; 0.049']],'LSTM configurations. The subject-independent row keeps all of a child&#39;s sequences on one side of each split.',3,(1,2))}
{fig('fig6-groupkfold.png','LSTM: label-stratified versus subject-independent evaluation. Error bars show standard deviation across folds.',5)}
<h2>Classical baselines</h2>
<p>SVM, Random Forest, MLP and XGBoost were trained on the same features. On eye tracking they scored 75.2% to 76.2%, about 2.8 points below the LSTM. Welch's t-tests on the five folds did not show this gap to be statistically significant (p between 0.32 and 0.52). On handwriting, XGBoost reached 87.1% against 88.4% for the CNN.</p>
{fig('fig7-baselines.png','Classical ML baselines versus deep learning, by branch.',6)}
<h2>Fusion</h2>
{table(['Configuration','Accuracy','AUC'],[['Baseline CNN + single-input LSTM','95.0%','0.996'],['CNN v3 + dual-input LSTM','93.0%','0.991']],'Fusion results on simulated pairing. No child provided both handwriting and eye-tracking data, so pairs were matched by class label. These numbers show the design works. They do not measure real multimodal accuracy.',4,(1,2))}
{fig('fig9-unimodal-vs-fusion.png','Unimodal versus multimodal accuracy in this study.',7)}
''')

# ---------------- Limitations
ppage('limitations.html', 'Limitations', f'''
<h1>Limitations</h1>
<p class="lead">These are the main reasons the results should be read with care.</p>
<div class="card"><h3>Simulated pairing inflates the fusion numbers</h3><p>The two datasets share no children. Fusion was trained and tested on pairs matched by class label, so label information leaks into the fusion layer. The 93 to 95% figures are a ceiling for feasibility, not a result. The headline results are the single-branch ones.</p></div>
<div class="card"><h3>Small eye-tracking sample</h3><p>ETDD70 has 70 children and 210 sequences. Fold-to-fold accuracy ranged from 73.8% to 88.1%. The subject-independent check passed for the LSTM branch.</p></div>
<div class="card"><h3>No subject check for the handwriting branch</h3><p>The public handwriting dataset has no child identifiers. Its filenames show only seven numeric prefixes, and the whole Normal class (86,537 images) follows a different naming scheme. A subject-independent split was not possible.</p></div>
<div class="card"><h3>Labels are proxies</h3><p>Handwriting labels describe writing patterns, and the eye-tracking labels come from a study recruited through a counselling centre. Neither is a clinical diagnosis, which is why the site says "risk".</p></div>
<div class="card"><h3>The 40 to 60% band is a precaution</h3><p>Scores from 40% to 60% are reported as uncertain. This band was chosen by the team to avoid treating a near-tie as a clear answer. It was not derived from clinical data, and the 50% line itself is only the point where the model leans one way or the other.</p></div>
<div class="card"><h3>Hardware limits</h3><p>All training ran on a CPU-only laptop. That kept images at 32 by 32 pixels and limited hyperparameter searching. Higher resolutions may help with Reversal versus Normal confusion.</p></div>
<div class="card"><h3>Demo limits</h3><p>The demo expects a cropped single letter and fixation files from a lab-grade tracker. Photos of full pages and webcam gaze data are outside what the models were trained on.</p></div>
<h2>Planned next steps</h2>
<ol class="steps"><li>Collect handwriting and eye-tracking data from the same 15 to 25 children, with consent and a validated screening checklist.</li><li>Record subject identifiers so the handwriting branch can be tested subject-independently.</li><li>Try higher image resolution, more engineered features, and GRU or attention models.</li></ol>
''')

# ---------------- Next steps
ppage('next-steps.html', 'What to do next', f'''
<h1>What to do next</h1>
<p class="lead">A screening result is a starting point for a conversation. It is not an answer. This page explains what to do with each kind of result.</p>
{NOTICE}
<h2>If the score is 50% or more</h2>
<ul>
<li>Do not tell the child or the family that the child has dyslexia. Say that the screening found some patterns that are worth a closer look.</li>
<li>Show the report to the class teacher, the school counsellor or a special educator.</li>
<li>Suggest a full assessment by a qualified professional, such as a clinical psychologist, a developmental paediatrician or a special educator trained in learning difficulties. Only they can diagnose dyslexia.</li>
<li>Have the child's eyesight and hearing checked as well. Problems with either can affect reading and writing.</li>
</ul>
<h2>If the score is from 40% to 60%</h2>
<ul>
<li>The result is uncertain, so it is neither a flag nor an all-clear.</li>
<li>Repeat the screening on another day with 10 to 20 letters, and a fresh eye-tracking recording if you have one.</li>
<li>If you are still concerned, take the same steps as for a score of 50% or more.</li>
</ul>
<h2>If the score is below 40%</h2>
<ul>
<li>The tool found no warning signs. That does not rule out dyslexia.</li>
<li>The tool looks only at letter shapes and at eye movements during reading. Dyslexia can also show up in spelling, reading speed and sounding out new words.</li>
<li>If the child keeps struggling, speak to the teacher whatever the score says.</li>
</ul>
<h2>Signs worth mentioning to a teacher or doctor</h2>
<p>These are commonly described signs. Any one of them alone is not a reason to worry, but several together over time are worth raising.</p>
<ul>
<li>Reads slowly and with effort compared with classmates.</li>
<li>Finds it hard to sound out new words.</li>
<li>Spells the same word in different ways, or keeps making the same spelling mistakes.</li>
<li>Still mixes up similar letters such as b and d after the first years of school.</li>
<li>Avoids reading aloud or writing tasks.</li>
<li>Has a parent or sibling with reading difficulties.</li>
</ul>
<p>A teacher's observations count for more than this tool does.</p>
<h2>In India</h2>
<p>Specific learning disability is one of the disabilities recognised under the Rights of Persons with Disabilities Act, 2016. After an assessment, a certifying authority can issue a certificate that may support help in school and in exams. The rules differ by state and by school board, so ask the school or the district disability office what applies.</p>
<h2>If you are running the screening</h2>
<ul>
<li>Get permission from a parent or guardian first. A <a href="consent.html">printable information and consent sheet</a> is available.</li>
<li>Use a code instead of the child's name, in the code field and in the note.</li>
<li>Present it as a writing activity. It is not a test the child can fail.</li>
<li>Use 10 to 20 letters, written clearly, and photograph them in good light.</li>
</ul>
<h2>What this tool cannot do</h2>
<ul>
<li>It cannot diagnose dyslexia or any other condition.</li>
<li>It has not been tested on real children, so its accuracy there is unknown.</li>
<li>The eye-tracking model learned from Czech children, and the handwriting model from images in a public dataset.</li>
<li>The combined score was trained on pairs that were matched artificially, so it shows the design and not a measured accuracy.</li>
</ul>
<p><a href="limitations.html">Read the full list of limitations</a></p>
''')

# ---------------- Consent sheet
page('consent.html', 'Consent sheet', f'''
<div id="printable">
<div class="notice noprint"><b>Template.</b> This sheet was written by the project team. Before it is used with real children, ask your project guide or your institution's ethics committee to approve the wording, and add the school's details.</div>
<p class="noprint"><button class="btn" type="button" onclick="window.print()">Print this sheet</button></p>
<h1>Information and consent sheet for parents and guardians</h1>
<p>School or organisation: ______________________________ &nbsp; Date: ______________<br>Child's name (optional): ______________________________ &nbsp; Child code: ______________</p>
<h2>What this is</h2>
<p>This is a computer tool, built by students at Godavari Institute of Engineering and Technology, Rajahmundry, that looks at a child's handwriting of single letters and, if an eye tracker is available, at eye movements during reading. It is a screening aid. It does not diagnose dyslexia or any other condition, and it has not yet been clinically validated on real children.</p>
<h2>What would happen</h2>
<p>Your child writes 10 to 20 letters, which are photographed or scanned. If an eye tracker is used, your child reads a short text while it records. It is presented as a writing activity, and your child can stop at any time.</p>
<h2>What is kept</h2>
<p>We keep a child code, the age, the sex, the class, a short note, the answers to the ten-question checklist if one was filled in, and the scores, with the date and time and the name, organisation and login email of the person who ran the screening. If you give the child's name it is kept as well, and it is hidden in lists. An emailed copy of the report shows it unless the sender chooses to hide it. We do not keep the photographs or the eye recordings. The photographs are processed on the device and are not uploaded. The saved summary is kept in a password-protected online account that only the person running the screening can open. A copy of the report is emailed only if you ask for it, and only to the address you give.</p>
<h2>What the result means</h2>
<p>The result is not a diagnosis. If the tool flags something, we will suggest speaking to the class teacher and to a qualified professional. A low score does not mean that there is no difficulty.</p>
<h2>Your choice</h2>
<p>Taking part is voluntary. You can say no, or withdraw at any time, and it will not affect your child's schooling in any way. To have your child's record deleted, quote the child code and write to gunashekarkhandapu@gmail.com.</p>
<h2>Consent</h2>
<p>&#9744; I have read this sheet and my questions have been answered.<br>
&#9744; I agree that my child's handwriting (and eye movements, if recorded) may be used for this screening.<br>
&#9744; I agree that the summary of scores may be kept for the project.<br>
&#9744; I agree that the result may be shared with my child's class teacher. (Optional)</p>
<p>Parent or guardian name: ____________________ &nbsp; Relationship: ____________<br><br>
Signature: ______________________________ &nbsp; Date: ______________</p>
<p>Researcher name: ______________________________<br><br>
Signature: ______________________________ &nbsp; Date: ______________</p>
</div>
''')

# ---------------- History
page('history.html', 'History', f'''
<h1>History</h1>
<p class="lead">Your saved screenings. Only the child details, note and scores are kept. The pictures and the eye-tracking files are never saved.</p>
<div class="panel"><div id="histauth"></div></div>
<div id="histtools" style="display:none">
<div class="row"><div><label for="histfilter">Find a name or code</label><input id="histfilter" type="text" style="width:200px"></div>
<button class="btn ghost" id="histcsv" type="button">Export to spreadsheet (CSV)</button>
<button class="btn ghost" id="histdelall" type="button">Delete everything</button></div>
<label class="check small"><input type="checkbox" id="histshow"> <span>Show full names and codes (they are hidden by default, like an account number on a statement)</span></label>
<p class="small muted">Names and codes are hidden on this screen only. Downloaded files, PDFs and emailed reports always show the full name.</p>
<p id="histmsg" class="small" role="status"></p>
</div>
<div id="trendbox"></div>
<div id="classbox"></div>
<div id="histlist"></div>
<div id="histview"></div>
''', '<script src="vendor/jspdf.umd.min.js"></script><script src="js/report.js"></script><script src="js/share.js"></script><script src="js/classview.js"></script><script src="js/firebase-config.js"></script><script src="js/store.js"></script><script src="js/history.js"></script>')

# ---------------- Privacy and about
page('privacy.html', 'Privacy and about', f'''
<h1>Privacy and about</h1>
<h2>What stays on your device</h2>
<p>The models run in your browser. The handwriting pictures and the eye-tracking files are never uploaded to any server, and they are never saved.</p>
<h2>What is saved</h2>
<ul>
<li>Only if you choose Save to history: the child code, the name, sex and class if you entered them, the age, the note, your checklist answers if you gave any, the scores and the model set. The date and time, and who ran the screening (the name and organisation you typed, and your login email), are saved with it.</li>
<li>If cloud login is on, this summary is kept in your own account on Google Firebase, and only you can read it. Otherwise it stays in this browser.</li>
<li>The History list hides the name and code by default. Downloaded files, PDFs and emailed copies always show the full name and code. On screen, only the last few characters of the code are shown, the way an account number is on a bank statement.</li>
<li>You can delete one screening, or everything, on the History page.</li>
</ul>
<h2>Sending a report</h2>
<p>The site has no mail server. When you use Open in Gmail or Other mail app, the site opens a message that is already written, and the email goes from your own account. The address you type is not stored. The PDF is made on your device and is not uploaded anywhere.</p>
<h2>Other points</h2>
<ul>
<li>The site does not use tracking cookies or analytics.</li>
<li>After the first visit the pages and models are kept on the device, so screening also works without internet, and the site can be installed from the browser menu. Saving needs internet, because the history is kept in your account.</li>
<li>Do not use pictures or recordings of a child without permission from a parent or guardian.</li>
<li><a href="consent.html">Print the consent sheet</a></li>
<li>This is a screening aid. It does not give a diagnosis and it has not been clinically validated.</li>
</ul>
<h2>About</h2>
<p>Built by Gunashekar Naidu Khandapu, Kotari Gopi and Vishnu Malireddy, Computer Science and Engineering (Data Science), Godavari Institute of Engineering and Technology, Rajahmundry, under Dr. Shrija Madhu, Dr. T. Jayananda Kumar and Ms. Y. Bindu Rajshri.</p>
<p>Contact: <a href="mailto:gunashekarkhandapu@gmail.com">gunashekarkhandapu@gmail.com</a></p>
<h2>Data and credits</h2>
<ul><li>Handwriting: Isa et al. dyslexia handwriting dataset, published on Kaggle.</li><li>Eye tracking: ETDD70 (Dostalova et al., SISAP 2024), available on Zenodo.</li><li>In-browser inference: ONNX Runtime Web.</li><li>Fonts: Bricolage Grotesque and Source Serif 4, both under the SIL Open Font License.</li></ul>
''')

# ---------------- Team
ppage('team.html', 'Team and privacy', f'''
<h1>Team and privacy</h1>
<h2>Authors</h2>
<div class="grid g2">
<div class="card"><h3>Faculty</h3><p>Dr. Shrija Madhu, Computer Science and Engineering (Data Science), Godavari Global University<br>Dr. T. Jayananda Kumar, Mechanical Engineering, Godavari Global University<br>Ms. Y. Bindu Rajshri, Computer Science and Engineering (Data Science), Godavari Global University</p></div>
<div class="card"><h3>Students</h3><p>Gunashekar Naidu Khandapu (team lead)<br>Kotari Gopi<br>Vishnu Malireddy<br><span class="muted small">Computer Science and Engineering (Data Science), Godavari Institute of Engineering and Technology, Rajahmundry, India</span></p></div>
</div>
<p>Contact: <a href="mailto:gunashekarkhandapu@gmail.com">gunashekarkhandapu@gmail.com</a></p>
<h2>Privacy</h2>
<ul><li>The models run in your browser. Your pictures and eye-tracking files are never uploaded to any server.</li><li>If you choose Save to history, only the child code, age, class, note, checklist answers, scores and model set are stored. If cloud login is switched on, that summary is kept in your own account on Google Firebase, and only you can read it. Otherwise it stays in your browser.</li><li>Use a code instead of a name, and keep names out of the note. You can delete one screening or everything on the History page.</li><li>The site does not use tracking cookies or analytics.</li><li>After the first visit the pages and models are kept on the device, so screening also works without internet, and the site can be installed from the browser menu (Install app). Saving to history needs internet, because the history is kept in your account.</li><li>Please do not use images or recordings of children unless you have permission from a parent or guardian.</li></ul>
<h2>Data and credits</h2>
<ul><li>Handwriting: Isa et al. dyslexia handwriting dataset, published on Kaggle.</li><li>Eye tracking: ETDD70 (Dostalova et al., SISAP 2024), available on Zenodo.</li><li>In-browser inference: ONNX Runtime Web.</li><li>Fonts: Bricolage Grotesque and Source Serif 4, both under the SIL Open Font License.</li></ul>
''')
# the figures that only the project pages use move with them
os.makedirs(os.path.join(PM, 'assets'), exist_ok=True)
for f in sorted(os.listdir(os.path.join(OUT, 'assets'))):
    if f.startswith('fig'):
        shutil.move(os.path.join(OUT, 'assets', f), os.path.join(PM, 'assets', f))
print('pages written')
import make_pwa; make_pwa.build()
