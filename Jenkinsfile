pipeline {
  agent any

  environment {
    APP_NAME = 'workbridge-app'
    IMAGE_TAG = "${env.BUILD_NUMBER ?: 'latest'}"
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
      }
    }

    stage('Install & Syntax Check') {
      steps {
        sh 'node --version'
        sh 'npm --prefix backend ci'
        sh 'node --check backend/server.js backend/mediaStorage.js backend/attendanceRoutes.js backend/authRoutes.js'
      }
    }

    stage('Run Automated Tests') {
      steps {
        sh 'npm --prefix backend test'
      }
    }

    stage('Build Docker Image') {
      steps {
        sh "docker build -t ${APP_NAME}:${IMAGE_TAG} -t ${APP_NAME}:latest ."
      }
    }

    stage('Deploy & Health Check') {
      steps {
        sh '''
          docker stop workbridge-live || true
          docker rm workbridge-live || true
          docker run -d --name workbridge-live --restart unless-stopped \
            -p 3000:3000 --env-file backend/.env ${APP_NAME}:latest
          sleep 5
          curl -fsS http://127.0.0.1:3000/api/health
        '''
      }
    }
  }
}
