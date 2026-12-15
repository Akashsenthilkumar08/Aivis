// C++20 Online Execution
#include <iostream>
#include <vector>
#include <numeric>

int main() {
    std::cout << "⚡ Hello from C++ (GCC 14)!" << std::endl;
    std::vector<int> v = {10, 20, 30, 40, 50};
    int sum = std::accumulate(v.begin(), v.end(), 0);
    std::cout << "Vector sum: " << sum << std::endl;
    return 0;
}
