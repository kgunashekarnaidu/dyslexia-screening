# Serves the static site. Build: docker build -t dyslexia-site .   Run: docker run -p 8080:8080 dyslexia-site
FROM python:3.12-slim
WORKDIR /site
COPY docs/ /site/
EXPOSE 8080
CMD ["python", "-m", "http.server", "8080"]
