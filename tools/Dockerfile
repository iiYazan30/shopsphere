FROM python:3.14-slim
WORKDIR /app
COPY tools/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY kit/generator kit/workload tools/patch_workload.py tools/date_abandoned.py ./
RUN python patch_workload.py
