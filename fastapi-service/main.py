from fastapi import FastAPI
import random
import time

app = FastAPI()

@app.get("/test")
def test():
    return {
        "message": "Hello from FastAPI",
        "timestamp": time.time()
    }

@app.get("/weather")
def weather():
    cities = ["London", "Tokyo", "Paris", "New York"]
    return {
        "city": random.choice(cities),
        "temperature": random.randint(10, 35),
        "condition": random.choice(["sunny", "cloudy", "rainy"])
    }

@app.get("/slow")
def slow():
    # used in step 7 to test the circuit breaker
    time.sleep(3)
    return {"message": "This took 3 seconds"}