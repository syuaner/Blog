---
title: 示例：算法题解与代码高亮测试
published: 2026-12-14
description: 一篇用于测试技术笔记分类、WP 标签与代码块渲染效果的示例文章。
tags: [WP]
category: 技术笔记
draft: false
---

## 思路简述

这是一篇示例技术笔记。以后写解题 WriteUp 时可以归入 **技术笔记** 分类并打上 `WP` 标签；如果是看过的论文精简版，也可以放在 **技术笔记** 分类下并打上 `论文` 标签。

## 代码示例

```cpp
#include <iostream>
#include <vector>
using namespace std;

int main() {
    vector<int> nums = {1, 2, 3, 4, 5};
    int sum = 0;
    for (int x : nums) {
        sum += x;
    }
    cout << "Sum = " << sum << endl;
    return 0;
}
```

```python
def binary_search(arr: list[int], target: int) -> int:
    left, right = 0, len(arr) - 1
    while left <= right:
        mid = (left + right) // 2
        if arr[mid] == target:
            return mid
        if arr[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1
```
