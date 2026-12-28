FROM python:3.14-slim
WORKDIR /app
COPY tools/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY kit/generator kit/workload ./
# The kit's "today" is 2026-09-13. Our data is loaded shifted by 105 days (15 weeks).
RUN grep -q '2026-09-13 00:00:00' run_workload.py \
 && sed -i 's/2026-09-13 00:00:00/2026-12-27 00:00:00/' run_workload.py
