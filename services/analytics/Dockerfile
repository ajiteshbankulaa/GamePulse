FROM python:3.13-slim
RUN pip install --no-cache-dir "psycopg[binary]==3.2.10"
COPY compare.py /
USER 10001
CMD ["python","/compare.py"]
