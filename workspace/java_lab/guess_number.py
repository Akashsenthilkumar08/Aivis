# guess_number.py
import random
import sys

# --------------------------------------------------------------
# Configuration per difficulty
# --------------------------------------------------------------
DIFFICULTIES = {
    "1": {"name": "Easy",   "range": (1, 50),  "max_attempts": 10, "base_score": 10},
    "2": {"name": "Medium", "range": (1, 100), "max_attempts": 7,  "base_score": 20},
    "3": {"name": "Hard",   "range": (1, 200), "max_attempts": 5,  "base_score": 30},
}

# --------------------------------------------------------------
def clear_screen():
    """Clear terminal screen for a cleaner UI."""
    print("\033c", end="")

# --------------------------------------------------------------
def prompt_difficulty() -> dict:
    """Ask the player to pick a difficulty and return its config."""
    clear_screen()
    print("=== Guess the Number ===\n")
    print("Select difficulty:")
    for key, cfg in DIFFICULTIES.items():
        low, high = cfg["range"]
        print(f"  {key}. {cfg['name']} (range {low}-{high}, {cfg['max_attempts']} attempts)")
    while True:
        choice = input("\nEnter 1, 2 or 3: ").strip()
        if choice in DIFFICULTIES:
            return DIFFICULTIES[choice]
        print("❌ Invalid choice – please type 1, 2 or 3.")

# --------------------------------------------------------------
def get_guess(low: int, high: int) -> int:
    """Prompt the player for a numeric guess within the given bounds."""
    while True:
        try:
            guess = int(input(f"🔢 Your guess ({low}-{high}): ").strip())
            if low <= guess <= high:
                return guess
            else:
                print(f"⚠️  Guess must be between {low} and {high}.")
        except ValueError:
            print("⚠️  Please enter a valid integer.")

# --------------------------------------------------------------
def play_round(total_score: int) -> int:
    """Play a single round and return the updated total score."""
    cfg = prompt_difficulty()
    low, high = cfg["range"]
    secret = random.randint(low, high)
    attempts_left = cfg["max_attempts"]
    round_score = cfg["base_score"]
    print(f"\n🤫 I've picked a number between {low} and {high}.")
    print(f"You have {attempts_left} attempts. Good luck!\n")

    while attempts_left > 0:
        guess = get_guess(low, high)
        attempts_left -= 1
        round_score -= 1  # cost of each guess

        if guess == secret:
            print(f"\n🎉 Correct! The number was {secret}.")
            print(f"⭐️ You earned {round_score} points this round.")
            total_score += round_score
            break
        else:
            hint = "Too low!" if guess < secret else "Too high!"
            if abs(guess - secret) <= 5:
                hint += " 🔥 Warm!"
            print(f"{hint} Attempts left: {attempts_left}")
    else:
        print(f"\n💀 Out of attempts! The number was {secret}.")
        print("You earn 0 points this round.")
        round_score = 0

    print(f"\n💯 Total score so far: {total_score}\n")
    return total_score

# --------------------------------------------------------------
def ask_replay() -> bool:
    """Ask the player if they want to play again."""
    while True:
        ans = input("Play another round? (y/n): ").strip().lower()
        if ans in ("y", "yes"):
            return True
        if ans in ("n", "no"):
            return False
        print("❓ Please answer with 'y' or 'n'.")

# --------------------------------------------------------------
def main():
    total_score = 0
    while True:
        total_score = play_round(total_score)
        if not ask_replay():
            break
    print("\n🏁 Thanks for playing! Your final score:", total_score)
    sys.exit(0)

# --------------------------------------------------------------
if __name__ == "__main__":
    main()
