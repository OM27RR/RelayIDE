import type { ExecutionRecord, FileNode, ProjectCollaborator } from '@devsync/shared';

const NOW = '2026-11-30T10:00:00.000Z';

export const INITIAL_PROJECT = {
  id: 'algolab-demo',
  name: 'AlgoLab',
};

export const INITIAL_COLLABORATORS: ProjectCollaborator[] = [
  {
    userId: 'user-du',
    name: 'Dev User',
    email: 'dev@devsync.io',
    avatarColor: '#6366F1',
    role: 'owner',
  },
  {
    userId: 'user-am',
    name: 'Aarav Mehta',
    email: 'aarav@devsync.io',
    avatarColor: '#818CF8',
    role: 'editor',
  },
  {
    userId: 'user-ml',
    name: 'Maya Lin',
    email: 'maya@devsync.io',
    avatarColor: '#10B981',
    role: 'editor',
  },
];

export const INITIAL_FILES: FileNode[] = [
  { id: 'folder-graphs', name: 'graphs', type: 'folder', parentId: null, updatedAt: NOW },
  { id: 'file-bfs', name: 'bfs.cpp', type: 'file', parentId: 'folder-graphs', language: 'cpp', updatedAt: NOW },
  { id: 'folder-tests', name: 'tests', type: 'folder', parentId: null, updatedAt: NOW },
  { id: 'file-verify', name: 'verify.js', type: 'file', parentId: 'folder-tests', language: 'javascript', updatedAt: NOW },
  { id: 'file-solver', name: 'solver.py', type: 'file', parentId: null, language: 'python', updatedAt: NOW },
  { id: 'file-utils', name: 'utils.js', type: 'file', parentId: null, language: 'javascript', updatedAt: NOW },
];

export const INITIAL_FILE_CONTENTS: Record<string, string> = {
  'file-solver': `# Weighted shortest-path solver (Dijkstra)
import heapq

def dijkstra_shortest_path(weighted_graph, start):
    distances = {node: float("inf") for node in weighted_graph}
    distances[start] = 0
    heap = [(0, start)]

    while heap:
        current_cost, node = heapq.heappop(heap)
        if current_cost > distances[node]:
            continue
        for neighbor, weight in weighted_graph[node]:
            next_cost = current_cost + weight
            if next_cost < distances[neighbor]:
                distances[neighbor] = next_cost
                heapq.heappush(heap, (next_cost, neighbor))

    return distances

graph = {
    "A": [("B", 4), ("C", 2)],
    "B": [("C", 5), ("D", 10)],
    "C": [("E", 3)],
    "D": [("F", 11)],
    "E": [("D", 4)],
    "F": [],
}

print("Shortest paths from A:", dijkstra_shortest_path(graph, "A"))
`,
  'file-bfs': `#include <iostream>
#include <queue>
#include <vector>

int main() {
    std::vector<std::vector<int>> adj = {
        {1, 2}, {0, 3, 4}, {0, 4}, {1, 5}, {1, 2, 5}, {3, 4}
    };
    std::vector<int> dist(adj.size(), -1);
    std::queue<int> q;

    dist[0] = 0;
    q.push(0);

    std::cout << "BFS Traversal Order from Node 0:";
    while (!q.empty()) {
        int u = q.front();
        q.pop();
        std::cout << " " << u;
        for (int v : adj[u]) {
            if (dist[v] == -1) {
                dist[v] = dist[u] + 1;
                q.push(v);
            }
        }
    }
    std::cout << "\\nHop distance 0 -> 5: " << dist[5] << " hops\\n";
    return 0;
}
`,
  'file-utils': `export function formatEdgeList(edges) {
  return edges.map(([from, to, weight = 1]) => ({ from, to, weight }));
}

export function countVertices(graph) {
  return Object.keys(graph).length;
}
`,
  'file-verify': `import assert from 'node:assert/strict';
import { countVertices } from '../utils.js';

const sample = { A: ['B'], B: ['C'], C: [] };
assert.equal(countVertices(sample), 3);
console.log('All graph utility checks passed.');
`,
};

export const INITIAL_EXECUTIONS: ExecutionRecord[] = [
  {
    id: 'exec-2',
    projectId: INITIAL_PROJECT.id,
    userId: 'user-du',
    userName: 'Dev User',
    language: 'cpp',
    command: 'graphs/bfs.cpp',
    stdout:
      'Compiling bfs.cpp with -O2 -std=c++20 ... OK\nBFS Traversal Order from Node 0: 0 1 2 3 4 5\nHop distance 0 -> 5: 3 hops\nVisited 6/6 vertices in 0.04ms',
    stderr: '',
    exitCode: 0,
    durationMs: 64,
    createdAt: '2026-11-30T17:38:22.000Z',
  },
  {
    id: 'exec-1',
    projectId: INITIAL_PROJECT.id,
    userId: 'user-am',
    userName: 'Aarav Mehta',
    language: 'python',
    command: 'solver.py',
    stdout: "Shortest paths from A: {'A': 0, 'B': 4, 'C': 2, 'D': 9, 'E': 5, 'F': 20}",
    stderr: '',
    exitCode: 0,
    durationMs: 41,
    createdAt: '2026-11-30T17:34:10.000Z',
  },
];
