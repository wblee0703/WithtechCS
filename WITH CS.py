from flask import Flask, render_template, request, jsonify
import json
import os
import webbrowser
from threading import Timer

app = Flask(__name__)

# [수정] 파일 경로를 절대 경로로 설정하여 실행 위치에 상관없이 동작하도록 함
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# [수정] 데이터 관리를 위한 폴더 및 분리된 파일 경로 설정
DATA_DIR = os.path.join(BASE_DIR, 'data')
if not os.path.exists(DATA_DIR):
    os.makedirs(DATA_DIR)

FILE_SETUP = os.path.join(DATA_DIR, 'setup_data.json')
FILE_MAINTENANCE = os.path.join(DATA_DIR, 'maintenance_data.json')
FILE_HOME = os.path.join(DATA_DIR, 'home_data.json')
# 구버전 호환용 (마이그레이션)
OLD_DATA_FILE = os.path.join(BASE_DIR, 'withtech_data.json')

# 헬퍼 함수: JSON 파일 읽기
def load_json_file(filepath):
    if os.path.exists(filepath):
        try:
            with open(filepath, 'r', encoding='utf-8') as f:
                return json.load(f)
        except:
            return {}
    return {}

# 헬퍼 함수: JSON 파일 쓰기
def save_json_file(filepath, data):
    with open(filepath, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=4)

# 데이터 불러오기 함수 (분리된 파일 통합 로드)
def load_data():
    data = {}
    
    # 1. 분리된 파일들 로드
    setup = load_json_file(FILE_SETUP)
    maint = load_json_file(FILE_MAINTENANCE)
    home = load_json_file(FILE_HOME)
    
    # 데이터가 하나라도 있으면 병합해서 반환
    if setup or maint or home:
        data.update(setup)
        data.update(maint)
        data.update(home)
    # 2. 분리된 파일이 없고 구버전 파일이 있다면 로드 (마이그레이션 지원)
    elif os.path.exists(OLD_DATA_FILE):
        try:
            with open(OLD_DATA_FILE, 'r', encoding='utf-8') as f:
                data = json.load(f)
        except:
            data = {}
            
    return data

# 데이터 저장 함수 (데이터 분류 후 개별 저장)
def save_data(full_data):
    setup_data = {}
    maintenance_data = {}
    home_data = {}

    for key, value in full_data.items():
        if key == 'withtech_data':
            setup_data[key] = value
        elif key.startswith('details_'):
            maintenance_data[key] = value
        else:
            # user_accounts, system_logs 등은 home 데이터로 분류
            home_data[key] = value

    save_json_file(FILE_SETUP, setup_data)
    save_json_file(FILE_MAINTENANCE, maintenance_data)
    save_json_file(FILE_HOME, home_data)

# 1. HTML 페이지 연결
@app.route('/')
@app.route('/index.html') # [수정] index.html로 접속 시에도 홈으로 연결
def home():
    return render_template('index.html')

@app.route('/setup.html')
def setup():
    return render_template('setup.html')

@app.route('/maintenance.html')
def maintenance():
    return render_template('maintenance.html')

# 2. 데이터 통신 API (JavaScript와 통신)
@app.route('/api/data', methods=['GET', 'POST'])
def handle_data():
    if request.method == 'POST':
        # JS에서 보낸 데이터를 받아서 파일로 저장
        data = request.json
        save_data(data)
        return jsonify({"status": "success", "message": "저장되었습니다."})
    else:
        # 파일에 저장된 데이터를 JS로 보내줌
        return jsonify(load_data())

if __name__ == '__main__':
    # [추가] 서버 실행 시 1초 뒤에 브라우저를 자동으로 엽니다.
    if not os.environ.get("WERKZEUG_RUN_MAIN"):
        Timer(1, lambda: webbrowser.open('http://127.0.0.1:5500/')).start()
    app.run(debug=True, port=5500)
